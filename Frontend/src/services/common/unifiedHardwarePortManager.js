/**
 * Unified Hardware Port Manager
 * Standardized serial port management for all stages (Stage 1, 2, 4, 6, 7, 8, 9, etc.)
 * 
 * Capabilities:
 * 1. Independent Workstation Isolation:
 *    - System 1 (Host Server PC): Shows & connects to System 1's physical Device Manager ports.
 *    - System 2 (Client Workstation): Shows & connects ONLY to System 2's WebSerial ports.
 *    - System 1 ports NEVER leak to System 2. System 2 ports NEVER leak to System 1.
 * 2. Exact Device Manager Names: Formats ports as "USB Serial Port (COM3)", "USB Serial Port (COM4)",
 *    "Communications Port (COM1)".
 * 3. Cross-Stage Port Locking: Local exclusive locking across browser tabs on the same machine.
 * 4. Reload (F5) Persistence: Stays connected across browser reloads without prompting.
 * 5. Real-Time Hotplug: Listens to both 'connect' and 'disconnect' events.
 */

import webSerialService from './webSerialService';
import laserWebSerialService from './laserWebSerialService';
import pcbWebSerialService from './pcbWebSerialService';
import hardwarePortLockService, { extractPortIdentifier } from './hardwarePortLockService';
import localHardwareAgentService from './localHardwareAgentService';
import { jigService } from '../apiServices';

export function extractComKey(val) {
  if (!val) return '';
  const str = String(val).trim();
  const match = str.match(/COM\d+/i);
  return match ? match[0].toUpperCase() : '';
}

export function formatPortDisplayName(rawName) {
  if (!rawName) return '';
  const clean = String(rawName).trim();
  const comMatch = clean.match(/COM\d+/i);
  if (!comMatch) return clean;
  const com = comMatch[0].toUpperCase();
  if (/\(COM\d+\)/i.test(clean)) {
    return clean;
  }
  if (clean.toLowerCase().includes('communication') || com === 'COM1') {
    return `Communications Port (${com})`;
  }
  return `USB Serial Port (${com})`;
}

class UnifiedHardwarePortManager {
  constructor() {
    this._isServer = undefined;
  }

  /**
   * Check if native Web Serial API is supported in this browser
   */
  isSupported() {
    return typeof window !== 'undefined' && 'serial' in navigator;
  }

  getStorageKey(role, stageId = null) {
    const isStage9 = Number(stageId) === 9;
    if (role === 'laser') return isStage9 ? 'stage9_laser' : 'zenmeter_laser';
    if (role === 'pcb') return isStage9 ? 'stage9_pcb' : 'zenmeter_pcb';
    if (role === 'jig') return 'zenmeter_jig';
    if (role === 'print') return 'zenmeter_print';
    return isStage9 ? 'stage9_optical' : 'zenmeter_optical';
  }

  /**
   * Check if this browser is running on the Server Host PC (System 1)
   */
  isServerMachine() {
    if (this._isServer !== undefined) {
      return this._isServer;
    }
    if (typeof window !== 'undefined') {
      try {
        const saved = sessionStorage.getItem('zenmeter_is_server_machine');
        if (saved !== null) {
          this._isServer = saved === 'true';
          return this._isServer;
        }
      } catch (_) { }
      const h = window.location.hostname;
      return h === 'localhost' || h === '127.0.0.1';
    }
    return false;
  }

  /**
   * Get formatted list of COM ports for a given role and stage
   * ISOLATION RULE:
   * - System 1 (Server): Returns Windows Device Manager COM ports on System 1.
   * - System 2 (Client): Returns ONLY local WebSerial ports paired on System 2.
   * 
   * @param {string} role - 'optical', 'laser', 'jig', etc.
   * @param {number|string} stageId - e.g. 9, 8, 4
   * @param {string|null} otherConnectedPort - Port currently connected by another role on this stage
   * @param {string|null} currentConnectedPort - Port currently connected by this role
   */
  async getAvailablePorts(role = 'optical', stageId = null, otherConnectedPort = null, currentConnectedPort = null) {
    const list = [];
    const seenComKeys = new Set();
    const otherKey = otherConnectedPort ? (extractComKey(otherConnectedPort) || extractPortIdentifier(otherConnectedPort)) : null;
    const currentKey = currentConnectedPort ? (extractComKey(currentConnectedPort) || extractPortIdentifier(currentConnectedPort)) : null;

    // 1. Detect if this workstation is the Server Host PC (System 1) or a Remote Client (System 2)
    let isServer = false;
    let systemPorts = [];
    try {
      const res = await jigService.listUsbPorts();
      if (res && res.isServerMachine !== undefined) {
        isServer = Boolean(res.isServerMachine);
        this._isServer = isServer;
        try { sessionStorage.setItem('zenmeter_is_server_machine', String(isServer)); } catch (_) { }
      } else if (typeof window !== 'undefined') {
        const h = window.location.hostname;
        isServer = h === 'localhost' || h === '127.0.0.1';
        this._isServer = isServer;
      }

      // ONLY populate systemPorts if this is System 1 (Server PC)
      if (isServer) {
        if (res && Array.isArray(res.detailedPorts) && res.detailedPorts.length > 0) {
          systemPorts = res.detailedPorts;
        } else if (res && Array.isArray(res.ports)) {
          systemPorts = res.ports.map(p => ({
            path: p,
            friendlyName: formatPortDisplayName(p)
          }));
        }
      }
    } catch (_) {
      if (typeof window !== 'undefined') {
        const h = window.location.hostname;
        isServer = h === 'localhost' || h === '127.0.0.1';
        this._isServer = isServer;
      }
    }

    // 1b. Check if Local Hardware Agent is running on this client PC (System 2-7)
    let useLocalAgent = false;
    let localAgentPorts = [];
    if (!isServer) {
      useLocalAgent = await localHardwareAgentService.checkAvailability();
      if (useLocalAgent) {
        try {
          localAgentPorts = await localHardwareAgentService.getPorts();
        } catch (_) {
          localAgentPorts = [];
        }
      }
    }

    // 2. Scan WebSerial paired ports in the browser on THIS physical machine (only if Local Agent is NOT active)
    let webSerialPorts = [];
    if (!useLocalAgent && this.isSupported()) {
      try {
        const ports = await navigator.serial.getPorts();
        // Exclude ports that Chromium flags as physically disconnected (Chrome 128+)
        webSerialPorts = (ports || []).filter(p => p && p.connected !== false);
        if (!isServer && webSerialPorts.length === 0) {
          try {
            localStorage.removeItem('zenmeter_paired_ports_registry');
            localStorage.removeItem('zenmeter_laser_paired_ports_registry');
          } catch (_) { }
        }
      } catch (err) {
        console.warn('[UnifiedPortManager] Error querying paired ports:', err);
      }
    }

    // A. SYSTEM 1 SIDE: Add detected ports strictly from Windows Device Manager of the host machine
    if (isServer) {
      if (systemPorts.length > 0) {
        systemPorts.forEach(sp => {
          const rawName = sp.friendlyName || sp.shortName || sp.path;
          const comKey = extractComKey(rawName) || extractComKey(sp.path);
          if (!comKey || seenComKeys.has(comKey)) return;

          const cleanName = formatPortDisplayName(rawName);

          // Try to link matching WebSerial portObj if WebSerial has permission on System 1
          let matchingPortObj = null;
          if (webSerialPorts.length > 0) {
            matchingPortObj = webSerialPorts.find((wp, idx) => {
              if (wp.connected === false) return false;
              const info = wp.getInfo?.() || {};
              let devName = role === 'laser'
                ? laserWebSerialService.formatDeviceName(info, idx)
                : webSerialService.formatDeviceName(info, idx);
              if (extractComKey(devName) === comKey) return true;

              const vHex = info.usbVendorId ? info.usbVendorId.toString(16).toLowerCase() : '';
              const pHex = info.usbProductId ? info.usbProductId.toString(16).toLowerCase() : '';
              const spVid = sp.vendorId ? String(sp.vendorId).toLowerCase() : '';
              const spPid = sp.productId ? String(sp.productId).toLowerCase() : '';
              if (vHex && spVid && pHex && spPid && vHex.includes(spVid) && pHex.includes(spPid)) {
                return true;
              }
              if (webSerialPorts.length === 1 && comKey.toUpperCase() !== 'COM1') {
                return true;
              }
              return false;
            }) || null;
          }

          seenComKeys.add(comKey);

          const lock = hardwarePortLockService.checkLock(cleanName, stageId);
          const isOtherRoleTaken = Boolean(otherKey && comKey && otherKey === comKey);
          const isTaken = lock.isLocked || isOtherRoleTaken;
          const takenMsg = lock.isLocked ? ` (${lock.message})` : (isOtherRoleTaken ? ' (In use)' : '');

          list.push({
            value: cleanName,
            label: cleanName,
            portObj: matchingPortObj,
            isServerPort: true,
            isTaken,
            isReadOnly: lock.isReadOnly,
            takenMsg
          });
        });
      }
      // System 1 MUST NEVER add WebSerial ports that do not exist in Windows Device Manager!
    } else if (useLocalAgent) {
      // B1. SYSTEM 2-7 WITH LOCAL AGENT: Exact Windows Device Manager Ports (COM & LPT)
      localAgentPorts.forEach((ap) => {
        const rawName = ap.friendlyName || ap.path;
        const comKey = extractComKey(rawName) || extractComKey(ap.path);
        if (!comKey || seenComKeys.has(comKey)) return;

        seenComKeys.add(comKey);

        const lock = hardwarePortLockService.checkLock(rawName, stageId);
        const isOtherRoleTaken = Boolean(otherKey && comKey && otherKey === comKey);
        const isTaken = lock.isLocked || isOtherRoleTaken;
        const takenMsg = lock.isLocked ? ` (${lock.message})` : (isOtherRoleTaken ? ' (In use)' : '');

        list.push({
          value: rawName,
          label: rawName,
          comPath: ap.path,
          isLocalAgentPort: true,
          isServerPort: false,
          isTaken,
          isReadOnly: lock.isReadOnly,
          takenMsg
        });
      });
    } else {
      // B2. SYSTEM 2 SIDE (WebSerial fallback when Local Agent is not running)
      webSerialPorts.forEach((p, idx) => {
        if (p.connected === false) return;
        const info = p.getInfo?.() || {};

        let friendly = role === 'laser'
          ? laserWebSerialService.formatDeviceName(info, idx)
          : webSerialService.formatDeviceName(info, idx);

        let cleanName = formatPortDisplayName(friendly);
        if (!cleanName || cleanName.toLowerCase() === 'usb serial port') {
          cleanName = friendly || `Communications Port (Port #${idx + 1})`;
        }

        const comKey = extractComKey(cleanName) || `PORT_${idx}`;
        if (comKey && seenComKeys.has(comKey)) {
          const existing = list.find(item => extractComKey(item.value) === comKey);
          if (existing && !existing.portObj) {
            existing.portObj = p;
          }
          return;
        }

        seenComKeys.add(comKey);

        const lock = hardwarePortLockService.checkLock(cleanName, stageId);
        const itemMatchKey = extractComKey(cleanName) || extractPortIdentifier(cleanName);
        const isOtherRoleTaken = Boolean(
          (otherKey && itemMatchKey && otherKey === itemMatchKey) ||
          (otherConnectedPort && cleanName === otherConnectedPort)
        );
        const isTaken = lock.isLocked || isOtherRoleTaken;
        const takenMsg = lock.isLocked ? ` (${lock.message})` : (isOtherRoleTaken ? ' (In use)' : '');

        list.push({
          value: cleanName,
          label: cleanName,
          portObj: p,
          isServerPort: false,
          isTaken,
          isReadOnly: lock.isReadOnly,
          takenMsg
        });
      });
    }

    // C. If currently connected port is active on this machine, ensure it remains in the list
    if (currentConnectedPort) {
      const cleanConn = formatPortDisplayName(currentConnectedPort);
      const cKey = extractComKey(cleanConn) || cleanConn;
      const exists = list.some(item => (extractComKey(item.value) || item.value) === cKey);
      // On the server PC, never inject a port that does not exist in Windows Device Manager!
      const isValidServerPort = isServer && systemPorts.some(sp => extractComKey(sp.path || sp.friendlyName) === cKey);
      if (!exists && cKey && (!isServer || isValidServerPort)) {
        list.unshift({
          value: cleanConn,
          label: cleanConn,
          portObj: null,
          isServerPort: isServer,
          isTaken: false,
          isReadOnly: false,
          takenMsg: ''
        });
      }
    }

    return list;
  }

  isPortUsedByOtherRole(portObj, role) {
    if (!portObj) return false;
    if (role !== 'optical' && role !== 'jig' && role !== 'print' && webSerialService.port === portObj) return true;
    if (role !== 'laser' && laserWebSerialService.port === portObj) return true;
    if (role !== 'pcb' && pcbWebSerialService.port === portObj) return true;
    return false;
  }

  /**
   * Connect to a COM port
   * Works for both:
   * - System 1 (Server): Connects via Backend COM port or WebSerial
   * - System 2 (Client): Connects via WebSerial tunnel on System 2
   */
  async connectPort({
    role = 'optical',
    portName,
    stageId,
    stageName,
    portType = 'Hardware Port',
    config = {},
    operatorId = 'OPERATOR',
    autoRestore = false
  }) {
    if (!portName) {
      throw new Error('Please select a COM port from the dropdown.');
    }

    const cleanPortName = formatPortDisplayName(portName);
    const comKey = extractComKey(cleanPortName);

    // Verify cross-stage lock
    const lock = hardwarePortLockService.checkLock(cleanPortName, stageId);
    if (lock.isLocked) {
      throw new Error(`Port ${cleanPortName} is ${lock.message}`);
    }

    const isServer = this.isServerMachine();

    // 0. If running on Client PC (System 2-7) and Local Hardware Agent is active, connect directly via Agent (no Chrome popup!)
    if (!isServer && await localHardwareAgentService.checkAvailability()) {
      const targetComPath = comKey || portName;
      const displayLabel = portName;

      if (role === 'laser') {
        const result = await laserWebSerialService.connectLocalAgent(targetComPath, displayLabel, {
          ...config,
          stageId,
          stageName: stageName || `Stage ${stageId}`,
          portType: portType || 'Laser Port'
        });

        const storageKey = this.getStorageKey('laser', stageId);
        try {
          localStorage.setItem(`${storageKey}_was_connected`, 'true');
          localStorage.setItem(`${storageKey}_last_port`, displayLabel);
          localStorage.setItem(`${storageKey}_source`, 'local_agent');
          localStorage.setItem(`${storageKey}_manual_disconnect`, 'false');
        } catch (_) { }

        return {
          success: true,
          portName: displayLabel,
          source: 'local_agent',
          details: result
        };
      } else if (role === 'pcb') {
        const result = await pcbWebSerialService.connectLocalAgent(targetComPath, displayLabel, {
          ...config,
          stageId,
          stageName: stageName || `Stage ${stageId}`,
          portType: portType || 'PCB Port'
        });

        const storageKey = this.getStorageKey('pcb', stageId);
        try {
          localStorage.setItem(`${storageKey}_was_connected`, 'true');
          localStorage.setItem(`${storageKey}_last_port`, displayLabel);
          localStorage.setItem(`${storageKey}_source`, 'local_agent');
          localStorage.setItem(`${storageKey}_manual_disconnect`, 'false');
        } catch (_) { }

        return {
          success: true,
          portName: displayLabel,
          source: 'local_agent',
          details: result
        };
      } else {
        const result = await webSerialService.connectLocalAgent(targetComPath, displayLabel, operatorId, {
          ...config,
          stageId,
          stageName: stageName || `Stage ${stageId}`,
          portType: portType || 'Optical Port'
        });

        const storageKey = this.getStorageKey(role, stageId);
        try {
          localStorage.setItem(`${storageKey}_was_connected`, 'true');
          localStorage.setItem(`${storageKey}_last_port`, displayLabel);
          localStorage.setItem(`${storageKey}_source`, 'local_agent');
          localStorage.setItem(`${storageKey}_manual_disconnect`, 'false');
        } catch (_) { }

        return {
          success: true,
          portName: displayLabel,
          tunnelId: result?.tunnelId,
          source: 'local_agent',
          details: result
        };
      }
    }

    // 1. Try to find a matching paired WebSerial port on THIS machine
    let portObj = null;
    let portObjIndex = 0;
    const storageKeyForMeta = this.getStorageKey(role, stageId);
    let savedMeta = null;
    try {
      const rawMeta = localStorage.getItem(`${storageKeyForMeta}_port_meta`);
      if (rawMeta) savedMeta = JSON.parse(rawMeta);
    } catch (_) { }

    if (this.isSupported()) {
      try {
        const rawPorts = await navigator.serial.getPorts();
        const ports = (rawPorts || []).filter(p => p && p.connected !== false);
        if (ports && ports.length > 0) {
          const foundIdx = ports.findIndex((p, idx) => {
            if (this.isPortUsedByOtherRole(p, role)) return false;
            const info = p.getInfo?.() || {};
            const name = role === 'laser'
              ? laserWebSerialService.formatDeviceName(info, idx)
              : webSerialService.formatDeviceName(info, idx);
            if (name === cleanPortName || name === portName) return true;
            if (comKey && extractComKey(name) === comKey) return true;
            if (ports.length === 1 && !isServer) return true;
            return false;
          });
          if (foundIdx >= 0) {
            portObj = ports[foundIdx];
            portObjIndex = foundIdx;
          } else {
            const portNumMatch = String(cleanPortName).match(/Port\s*#(\d+)/i);
            if (portNumMatch) {
              const targetIdx = Number(portNumMatch[1]) - 1;
              if (targetIdx >= 0 && targetIdx < ports.length && !this.isPortUsedByOtherRole(ports[targetIdx], role)) {
                portObj = ports[targetIdx];
                portObjIndex = targetIdx;
              }
            }
          }

          // Fallback: match by saved (vid, pid, portIndex) metadata across F5 reloads
          if (!portObj && savedMeta) {
            const byExactMeta = ports[savedMeta.portIndex];
            if (byExactMeta && !this.isPortUsedByOtherRole(byExactMeta, role)) {
              const bInfo = byExactMeta.getInfo?.() || {};
              if ((bInfo.usbVendorId || 0) === (savedMeta.vid || 0) && (bInfo.usbProductId || 0) === (savedMeta.pid || 0)) {
                portObj = byExactMeta;
                portObjIndex = savedMeta.portIndex;
              }
            }
            if (!portObj) {
              const byVidPidIdx = ports.findIndex((p) => {
                if (this.isPortUsedByOtherRole(p, role)) return false;
                const bInfo = p.getInfo?.() || {};
                return (bInfo.usbVendorId || 0) === (savedMeta.vid || 0) && (bInfo.usbProductId || 0) === (savedMeta.pid || 0);
              });
              if (byVidPidIdx >= 0) {
                portObj = ports[byVidPidIdx];
                portObjIndex = byVidPidIdx;
              }
            }
          }

          // On System 2 (remote client): if exactly 1 unused paired port exists, use it!
          if (!portObj && !isServer) {
            const unused = ports.filter(p => !this.isPortUsedByOtherRole(p, role));
            if (unused.length === 1) {
              portObj = unused[0];
              portObjIndex = ports.indexOf(unused[0]);
            }
          }
        }
      } catch (_) { }
    }

    // 2. If running on Server (System 1) and no WebSerial portObj, connect via Backend API
    if (!portObj && isServer) {
      const targetPort = comKey || cleanPortName;
      let serverRes = null;

      if (role === 'laser') {
        const stage09Module = await import('../stages/stage09.service');
        const s9Service = stage09Module.stage09Service || stage09Module.default;
        serverRes = await s9Service.connectLaserPort({
          port: targetPort,
          baudRate: config.baudRate || 9600
        });
      } else if (role === 'pcb') {
        serverRes = await pcbWebSerialService.connectServerPort(targetPort, cleanPortName, config);
      } else if (Number(stageId) === 8) {
        const stage08Module = await import('../stages/stage08.service');
        const s8Service = stage08Module.stage08Service || stage08Module.default;
        serverRes = await s8Service.connectOpticalPort({
          port: targetPort,
          baudRate: config.baudRate || 9600,
          dataBits: config.dataBits || 8,
          parity: config.parity || 'None',
          stopBits: config.stopBits || 1
        });
      } else if (Number(stageId) === 9) {
        const stage09Module = await import('../stages/stage09.service');
        const s9Service = stage09Module.stage09Service || stage09Module.default;
        serverRes = await s9Service.connectOpticalPort({
          port: targetPort,
          baudRate: config.baudRate || 9600,
          dataBits: config.dataBits || 8,
          parity: config.parity || 'None',
          stopBits: config.stopBits || 1
        });
      } else {
        serverRes = await jigService.connectHardware({
          path: targetPort,
          port: targetPort,
          baudRate: config.baudRate || 9600,
          dataBits: config.dataBits || 8,
          parity: (config.parity || 'None').toLowerCase(),
          stopBits: config.stopBits || 1
        });
      }

      // Claim lock
      hardwarePortLockService.claimLock(cleanPortName, {
        stageId,
        stageName: stageName || `Stage ${stageId}`,
        portType: portType || 'Optical Port'
      });

      const storageKey = this.getStorageKey(role, stageId);
      try {
        localStorage.setItem(`${storageKey}_was_connected`, 'true');
        localStorage.setItem(`${storageKey}_last_port`, cleanPortName);
        localStorage.setItem(`${storageKey}_source`, 'server');
        localStorage.setItem(`${storageKey}_manual_disconnect`, 'false');
      } catch (_) { }

      return {
        success: true,
        portName: cleanPortName,
        source: 'server',
        details: serverRes
      };
    }

    // 3. Connect via WebSerial (System 2 or WebSerial on System 1)
    if (!portObj && autoRestore) {
      throw new Error(`Paired WebSerial port for ${cleanPortName} is not available for auto-restore.`);
    }

    let result = null;

    if (role === 'laser') {
      const laserConfig = {
        ...config,
        stageId,
        stageName: stageName || `Stage ${stageId}`,
        portType: portType || 'Laser Port',
        comPortLabel: cleanPortName,
        portIndex: portObjIndex
      };
      if (portObj) {
        if (comKey) laserWebSerialService.saveDeviceRegistryName(portObj.getInfo?.() || {}, portObjIndex, cleanPortName);
        result = await laserWebSerialService.connectPort(portObj, laserConfig);
      } else {
        result = await laserWebSerialService.requestPortAndConnect(laserConfig);
      }

      hardwarePortLockService.claimLock(cleanPortName, {
        stageId,
        stageName: stageName || `Stage ${stageId}`,
        portType: portType || 'Laser Port'
      });

      const storageKey = this.getStorageKey('laser', stageId);
      try {
        const activePort = laserWebSerialService.port;
        const pInfo = activePort?.getInfo?.() || {};
        localStorage.setItem(`${storageKey}_was_connected`, 'true');
        localStorage.setItem(`${storageKey}_last_port`, cleanPortName);
        localStorage.setItem(`${storageKey}_source`, 'client_webserial');
        localStorage.setItem(`${storageKey}_manual_disconnect`, 'false');
        localStorage.setItem(`${storageKey}_port_meta`, JSON.stringify({
          vid: pInfo.usbVendorId || 0,
          pid: pInfo.usbProductId || 0,
          portIndex: portObjIndex
        }));
      } catch (_) { }

      return {
        success: true,
        portName: cleanPortName,
        source: 'client_webserial',
        details: result
      };

    } else if (role === 'pcb') {
      const pcbConfig = {
        ...config,
        stageId,
        stageName: stageName || `Stage ${stageId}`,
        portType: portType || 'PCB Port'
      };
      result = await pcbWebSerialService.connectWebSerial(portObj, cleanPortName, pcbConfig);

      const storageKey = this.getStorageKey('pcb', stageId);
      try {
        const activePort = pcbWebSerialService.port;
        const pInfo = activePort?.getInfo?.() || {};
        localStorage.setItem(`${storageKey}_was_connected`, 'true');
        localStorage.setItem(`${storageKey}_last_port`, cleanPortName);
        localStorage.setItem(`${storageKey}_source`, 'client_webserial');
        localStorage.setItem(`${storageKey}_manual_disconnect`, 'false');
        localStorage.setItem(`${storageKey}_port_meta`, JSON.stringify({
          vid: pInfo.usbVendorId || 0,
          pid: pInfo.usbProductId || 0,
          portIndex: portObjIndex
        }));
      } catch (_) { }

      return {
        success: true,
        portName: cleanPortName,
        source: 'client_webserial',
        details: result
      };

    } else {
      if (portObj) {
        if (comKey) webSerialService.saveDeviceRegistryName(portObj.getInfo?.() || {}, portObjIndex, cleanPortName);
        result = await webSerialService.connectPort(portObj, operatorId, {
          ...config,
          stageId,
          stageName: stageName || `Stage ${stageId}`,
          portType: portType || 'Optical Port',
          comPortLabel: cleanPortName,
          portIndex: portObjIndex
        });
      } else {
        result = await webSerialService.requestPortAndConnect(operatorId, {
          ...config,
          stageId,
          stageName: stageName || `Stage ${stageId}`,
          portType: portType || 'Optical Port',
          comPortLabel: cleanPortName
        });
      }

      hardwarePortLockService.claimLock(cleanPortName, {
        stageId,
        stageName: stageName || `Stage ${stageId}`,
        portType: portType || 'Optical Port'
      });

      const storageKey = this.getStorageKey(role, stageId);
      try {
        const activePort = webSerialService.port;
        const pInfo = activePort?.getInfo?.() || {};
        localStorage.setItem(`${storageKey}_was_connected`, 'true');
        localStorage.setItem(`${storageKey}_last_port`, cleanPortName);
        localStorage.setItem(`${storageKey}_source`, 'client_webserial');
        localStorage.setItem(`${storageKey}_manual_disconnect`, 'false');
        localStorage.setItem(`${storageKey}_port_meta`, JSON.stringify({
          vid: pInfo.usbVendorId || 0,
          pid: pInfo.usbProductId || 0,
          portIndex: portObjIndex
        }));
      } catch (_) { }

      return {
        success: true,
        portName: cleanPortName,
        tunnelId: result?.tunnelId,
        source: 'client_webserial',
        details: result
      };
    }
  }

  /**
   * Disconnect port and release lock
   */
  async disconnectPort({ role = 'optical', portName = null, stageId = null }) {
    if (role === 'laser') {
      await laserWebSerialService.disconnect();
      if (this.isServerMachine()) {
        try {
          const stage09Module = await import('../stages/stage09.service');
          const s9 = stage09Module.stage09Service || stage09Module.default;
          await s9.disconnectLaserPort();
        } catch (_) { }
      }
      if (portName) hardwarePortLockService.releaseLock(portName, stageId);
      const storageKey = this.getStorageKey('laser', stageId);
      try {
        localStorage.setItem(`${storageKey}_was_connected`, 'false');
        localStorage.setItem(`${storageKey}_manual_disconnect`, 'true');
        localStorage.removeItem('zenmeter_laser_port_stage4');
        localStorage.removeItem(`${storageKey}_last_port`);
      } catch (_) { }
    } else if (role === 'pcb') {
      await pcbWebSerialService.disconnect();
      if (portName) hardwarePortLockService.releaseLock(portName, stageId);
      const storageKey = this.getStorageKey('pcb', stageId);
      try {
        localStorage.setItem(`${storageKey}_was_connected`, 'false');
        localStorage.setItem(`${storageKey}_manual_disconnect`, 'true');
        localStorage.removeItem(`${storageKey}_last_port`);
      } catch (_) { }
    } else {
      await webSerialService.disconnect();

      // If server port connection, also call server disconnect API
      if (this.isServerMachine()) {
        try {
          if (Number(stageId) === 8) {
            const stage08Module = await import('../stages/stage08.service');
            const s8 = stage08Module.stage08Service || stage08Module.default;
            await s8.disconnectOpticalPort({ port: portName });
          } else if (Number(stageId) === 9) {
            const stage09Module = await import('../stages/stage09.service');
            const s9 = stage09Module.stage09Service || stage09Module.default;
            await s9.disconnectOpticalPort({ port: portName });
          } else {
            await jigService.disconnectHardware();
          }
        } catch (_) { }
      }

      if (portName) hardwarePortLockService.releaseLock(portName, stageId);
      const storageKey = this.getStorageKey(role, stageId);
      try {
        localStorage.setItem(`${storageKey}_was_connected`, 'false');
        localStorage.setItem(`${storageKey}_manual_disconnect`, 'true');
        localStorage.removeItem(`${storageKey}_port_stage4`);
        localStorage.removeItem(`${storageKey}_last_port`);
      } catch (_) { }
    }
  }

  /**
   * Disconnect, clear ONLY this role's cached port labels & locks, and forget ONLY this role's WebSerial port
   * so the user can freshly pick/connect a port for this role without affecting other roles.
   */
  async resetAllPorts({ role = 'optical', portName = null, stageId = null } = {}) {
    const storageKey = this.getStorageKey(role, stageId);
    const rolePortObj = role === 'laser'
      ? laserWebSerialService.port
      : (role === 'pcb' ? pcbWebSerialService.port : webSerialService.port);

    let savedLastPort = portName;
    let savedMeta = null;
    try {
      if (!savedLastPort) savedLastPort = localStorage.getItem(`${storageKey}_last_port`);
      const rawMeta = localStorage.getItem(`${storageKey}_port_meta`);
      if (rawMeta) savedMeta = JSON.parse(rawMeta);
    } catch (_) { }

    try {
      await this.disconnectPort({ role, portName, stageId });
    } catch (_) { }

    try {
      localStorage.removeItem(`${storageKey}_was_connected`);
      localStorage.removeItem(`${storageKey}_last_port`);
      localStorage.removeItem(`${storageKey}_source`);
      localStorage.removeItem(`${storageKey}_manual_disconnect`);
      localStorage.removeItem(`${storageKey}_port_stage4`);
      localStorage.removeItem(`${storageKey}_port_meta`);
      if (role === 'laser') {
        localStorage.removeItem('zenmeter_laser_paired_ports_registry');
        sessionStorage.removeItem('zenmeter_laser_paired_ports_registry');
      } else if (role === 'optical' || role === 'jig' || role === 'print') {
        localStorage.removeItem('zenmeter_paired_ports_registry');
        sessionStorage.removeItem('zenmeter_paired_ports_registry');
      }
    } catch (_) { }

    if (portName) {
      hardwarePortLockService.releaseLock(portName, stageId);
    }

    if (this.isSupported()) {
      await new Promise((resolve) => setTimeout(resolve, 150));
      if (rolePortObj && typeof rolePortObj.forget === 'function') {
        if (!this.isPortUsedByOtherRole(rolePortObj, role)) {
          try { await rolePortObj.forget(); } catch (_) { }
        }
      } else {
        try {
          const allPorts = await navigator.serial.getPorts();
          const unusedPorts = (allPorts || []).filter(p => p && !this.isPortUsedByOtherRole(p, role));
          const targetIdxMatch = String(savedLastPort || '').match(/Port\s*#(\d+)/i);
          const targetIdx = targetIdxMatch ? (Number(targetIdxMatch[1]) - 1) : (savedMeta?.portIndex ?? -1);

          let forgotAny = false;
          if (targetIdx >= 0 && targetIdx < allPorts.length && !this.isPortUsedByOtherRole(allPorts[targetIdx], role)) {
            const target = allPorts[targetIdx];
            if (typeof target.forget === 'function') {
              try { await target.forget(); forgotAny = true; } catch (_) { }
            }
          }
          if (!forgotAny) {
            for (const p of unusedPorts) {
              if (typeof p.forget === 'function') {
                try { await p.forget(); } catch (_) { }
              }
            }
          }
        } catch (_) { }
      }
    }
  }

  /**
   * Pair a brand new port directly from Chrome device picker on THIS workstation
   */
  async pairNewPort(role = 'optical', assignedComName = '') {
    if (!this.isSupported()) {
      throw new Error('Web Serial API is only supported in Google Chrome or Microsoft Edge.');
    }
    const port = await navigator.serial.requestPort();
    if (!port) return null;

    const info = port.getInfo?.() || {};
    let cleanName = assignedComName ? formatPortDisplayName(assignedComName) : '';

    let pairedIdx = 0;
    try {
      const allPorts = await navigator.serial.getPorts();
      const idx = (allPorts || []).filter(p => p && p.connected !== false).indexOf(port);
      if (idx >= 0) pairedIdx = idx;
    } catch (_) { }

    if (!cleanName) {
      cleanName = role === 'laser'
        ? laserWebSerialService.formatDeviceName(info, pairedIdx)
        : webSerialService.formatDeviceName(info, pairedIdx);
    }

    if (!cleanName) {
      cleanName = this.isServerMachine() ? 'USB Serial Port (Server)' : 'USB Serial Port';
    }

    if (role === 'laser') {
      laserWebSerialService.saveDeviceRegistryName(info, pairedIdx, cleanName);
    } else {
      webSerialService.saveDeviceRegistryName(info, pairedIdx, cleanName);
    }

    return {
      port,
      friendlyName: cleanName
    };
  }

  /**
   * Auto-reconnect on page reload (F5) without disconnecting
   */
  async restorePortOnMount({
    role = 'optical',
    stageId,
    stageName,
    portType,
    config = {},
    operatorId = 'OPERATOR'
  }) {
    const storageKey = this.getStorageKey(role, stageId);

    // 0. Reuse in-memory open connections across React route / page changes
    if (role === 'pcb' && pcbWebSerialService.connected) {
      const stillActive = pcbWebSerialService.source !== 'client_webserial' || await pcbWebSerialService.checkPortStillConnected();
      if (stillActive) {
        return {
          success: true,
          portName: pcbWebSerialService.portName,
          source: pcbWebSerialService.source,
          reused: true
        };
      }
    }
    if (role === 'laser' && laserWebSerialService.connected) {
      const stillActive = laserWebSerialService.source !== 'client_webserial' || await laserWebSerialService.checkPortStillConnected();
      if (stillActive) {
        return {
          success: true,
          portName: laserWebSerialService.portName,
          source: laserWebSerialService.source,
          reused: true
        };
      }
    }
    if (role !== 'pcb' && role !== 'laser') {
      const webSerialActive = Boolean(
        webSerialService.isLocalAgent ||
        (webSerialService.port && await webSerialService.checkPortStillConnected())
      );
      if (webSerialActive) {
        return {
          success: true,
          portName: webSerialService.portName,
          tunnelId: webSerialService.tunnelId || null,
          source: webSerialService.isLocalAgent ? 'local_agent' : 'client_webserial',
          reused: true
        };
      }
    }

    let wasConnected = false;
    let manualDisconnect = false;
    let lastPort = null;
    let lastSource = null;

    try {
      wasConnected = localStorage.getItem(`${storageKey}_was_connected`) === 'true';
      manualDisconnect = localStorage.getItem(`${storageKey}_manual_disconnect`) === 'true';
      lastPort = localStorage.getItem(`${storageKey}_last_port`);
      lastSource = localStorage.getItem(`${storageKey}_source`);
    } catch (_) { }

    const isServer = this.isServerMachine();
    const hasLocalAgent = !isServer && await localHardwareAgentService.checkAvailability();

    // 0b. If Local Hardware Agent on System 2-7 already has this role open, re-attach immediately across F5 reload
    if (hasLocalAgent && !manualDisconnect) {
      try {
        const agentStatus = await localHardwareAgentService.getStatus();
        const agentConn = agentStatus?.[role];
        if (agentConn?.connected && (agentConn.friendlyName || agentConn.path)) {
          const portLabel = agentConn.friendlyName || agentConn.path;
          return await this.connectPort({
            role,
            portName: portLabel,
            stageId,
            stageName,
            portType,
            config: { ...config, ...(agentConn.config || {}) },
            operatorId
          });
        }
      } catch (_) { }
    }

    if (!wasConnected || manualDisconnect || !lastPort) {
      return null;
    }

    // Check if this is a server-managed port, Local Hardware Agent port, or client WebSerial port
    const availablePorts = await this.getAvailablePorts(role, stageId).catch(() => []);

    if (!isServer && !hasLocalAgent && lastSource !== 'server' && !this.isSupported()) {
      return null;
    }

    // Verify if lastPort is still physically present on this machine before restoring!
    try {
      const lastKey = extractComKey(lastPort);
      const isStillPresent = availablePorts.some(p => {
        const pKey = extractComKey(p.value);
        return pKey && lastKey ? pKey === lastKey : p.value === lastPort;
      });

      if (availablePorts.length > 0 && !isStillPresent && (isServer || hasLocalAgent || lastKey)) {
        const hasDifferentExplicitComs = availablePorts.every(p => {
          const pKey = extractComKey(p.value);
          return !lastKey || (pKey && pKey !== lastKey);
        });
        if (hasDifferentExplicitComs) {
          console.warn(`[UnifiedPortManager] Restore ${role} skipped: port ${lastPort} is not physically connected.`);
          try {
            localStorage.setItem(`${storageKey}_was_connected`, 'false');
          } catch (_) {}
          return null;
        }
      }
    } catch (_) { }

    const maxAttempts = 12; // Up to ~6 seconds (12 x 500ms) for Windows/Chrome to release COM handle after F5
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await this.connectPort({
          role,
          portName: lastPort,
          stageId,
          stageName,
          portType,
          config,
          operatorId,
          autoRestore: true
        });
      } catch (e) {
        const msg = String(e?.message || '').toLowerCase();
        const isManualOrBlocked = msg.includes('manual') || msg.includes('read only') || msg.includes('in use by');
        if (attempt === maxAttempts || isManualOrBlocked) {
          console.warn(`[UnifiedPortManager] Restore ${role} failed after ${attempt} attempt(s):`, e.message);
          return null;
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
    return null;
  }

  /**
   * Setup physical cable disconnect and connect watchers
   */
  setupHardwareListeners(onChanged) {
    const handleEvent = () => {
      if (onChanged) onChanged();
    };

    const unsubAgentPorts = localHardwareAgentService.onPortsChanged(handleEvent);
    const unsubAgentDisc = localHardwareAgentService.onDisconnected(handleEvent);

    let removeNative = () => {};
    if (this.isSupported()) {
      try {
        navigator.serial.addEventListener('connect', handleEvent);
        navigator.serial.addEventListener('disconnect', handleEvent);
        removeNative = () => {
          navigator.serial.removeEventListener('connect', handleEvent);
          navigator.serial.removeEventListener('disconnect', handleEvent);
        };
      } catch (_) { }
    }

    return () => {
      unsubAgentPorts();
      unsubAgentDisc();
      removeNative();
    };
  }

  setupDisconnectWatcher(roleOrOptions = 'optical', onUnplugged) {
    let targetRole = 'all';
    let callback = null;

    if (typeof roleOrOptions === 'string') {
      targetRole = roleOrOptions;
      callback = onUnplugged;
    } else if (typeof roleOrOptions === 'object' && roleOrOptions !== null) {
      callback = roleOrOptions.onDisconnect || roleOrOptions.onUnplugged;
      targetRole = roleOrOptions.role || 'all';
    } else if (typeof roleOrOptions === 'function') {
      callback = roleOrOptions;
      targetRole = 'all';
    }

    const unsubAgentDisc = localHardwareAgentService.onDisconnected(async (msg) => {
      if (!msg || !msg.role) return;
      if (targetRole !== 'all' && targetRole !== msg.role) return;
      const pName = msg.friendlyName || msg.path;
      if (msg.role === 'laser') {
        await laserWebSerialService.disconnect(true);
        if (pName) hardwarePortLockService.releaseLock(pName);
        try {
          ['zenmeter_laser', 'stage9_laser'].forEach((k) => {
            localStorage.setItem(`${k}_was_connected`, 'false');
            localStorage.removeItem(`${k}_last_port`);
          });
        } catch (_) { }
      } else if (msg.role === 'pcb') {
        await pcbWebSerialService.disconnect(true);
        if (pName) hardwarePortLockService.releaseLock(pName);
        try {
          ['zenmeter_pcb', 'stage9_pcb'].forEach((k) => {
            localStorage.setItem(`${k}_was_connected`, 'false');
            localStorage.removeItem(`${k}_last_port`);
          });
        } catch (_) { }
      } else if (msg.role === 'optical' || msg.role === 'jig' || msg.role === 'print') {
        await webSerialService.disconnect(true);
        if (pName) hardwarePortLockService.releaseLock(pName);
        const keys = msg.role === 'jig' ? ['zenmeter_jig'] : (msg.role === 'print' ? ['zenmeter_print'] : ['zenmeter_optical', 'stage9_optical']);
        try {
          keys.forEach((k) => {
            localStorage.setItem(`${k}_was_connected`, 'false');
            localStorage.removeItem(`${k}_last_port`);
          });
        } catch (_) { }
      }
      if (callback) callback(msg.role, pName, msg.reason);
    });

    let removeNative = () => {};
    if (this.isSupported()) {
      const handleDisconnect = async (event) => {
        const port = event?.port || event?.target;

        // Check Laser service
        if (targetRole === 'all' || targetRole === 'laser') {
          if (laserWebSerialService.port && (laserWebSerialService.port === port || !await laserWebSerialService.checkPortStillConnected?.())) {
            const pName = laserWebSerialService.portName;
            await this.disconnectPort({ role: 'laser', portName: pName });
            if (callback) callback('laser', pName);
          }
        }

        // Check PCB service
        if (targetRole === 'all' || targetRole === 'pcb') {
          if (pcbWebSerialService.port && (pcbWebSerialService.port === port || !await pcbWebSerialService.checkPortStillConnected?.())) {
            const pName = pcbWebSerialService.portName;
            await this.disconnectPort({ role: 'pcb', portName: pName });
            if (callback) callback('pcb', pName);
          }
        }

        // Check Jig / Optical / Print service
        if (targetRole === 'all' || targetRole === 'optical' || targetRole === 'jig' || targetRole === 'print') {
          if (webSerialService.port && (webSerialService.port === port || !await webSerialService.checkPortStillConnected?.())) {
            const pName = webSerialService.portName;
            const roleToUse = targetRole === 'jig' ? 'jig' : (targetRole === 'print' ? 'print' : 'optical');
            await this.disconnectPort({ role: roleToUse, portName: pName });
            if (callback) callback(roleToUse, pName);
          }
        }
      };

      try {
        navigator.serial.addEventListener('disconnect', handleDisconnect);
        removeNative = () => {
          navigator.serial.removeEventListener('disconnect', handleDisconnect);
        };
      } catch (_) { }
    }

    return () => {
      unsubAgentDisc();
      removeNative();
    };
  }
}

export const unifiedHardwarePortManager = new UnifiedHardwarePortManager();
export default unifiedHardwarePortManager;
