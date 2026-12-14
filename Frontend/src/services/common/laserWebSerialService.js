import webSerialService from './webSerialService';
import hardwarePortLockService, { extractPortIdentifier } from './hardwarePortLockService';
import localHardwareAgentService from './localHardwareAgentService';

/**
 * LaserWebSerialService
 * Handles Web Serial connection and real-time ASCII communication with Laser Marking Machine
 * Specification: 9600 Baud, 8 Data Bits, 1 Stop Bit, No Parity (8-N-1)
 *
 * Protocol:
 * Laser asks meter_serial -> respond with meter_serial_no<CR> (\r)
 * Laser asks imei_no      -> respond with imei_no<CR> (\r)
 * Laser asks nic_sr_no    -> respond with nic_sr_no<CR> (\r)
 * Laser asks mm_yyyy      -> respond with mm_yyyy<CR> (\r)
 * Every time laser asks, immediately respond with requested value.
 */

class LaserWebSerialService {
  constructor() {
    this.port = null;
    this.reader = null;
    this.writer = null;
    this.connected = false;
    this.portName = 'Laser Serial Port';
    this.rxBuffer = '';
    this.activeMeterData = null;
    this.activePrintSession = null;
    this.isLaserActive = false;
    this.listeners = new Set();
    this.logListeners = new Set();
    this.sessionListeners = new Set();
    this.isLocalAgent = false;
    this.unsubscribeAgentRx = null;
  }

  onSession(callback) {
    this.sessionListeners.add(callback);
    return () => this.sessionListeners.delete(callback);
  }

  notifySession() {
    const sessionData = {
      isLaserActive: this.isLaserActive,
      sent: this.activePrintSession?.sent || { meter_serial: false, imei_no: false, nic_sr_no: false, mm_yyyy: false }
    };
    this.sessionListeners.forEach(cb => {
      try { cb(sessionData); } catch (_) { }
    });
  }

  hasNativeSerial() {
    return typeof window !== 'undefined' && 'serial' in navigator;
  }

  getDeviceRegistry() {
    if (typeof window === 'undefined') return {};
    try {
      try { localStorage.removeItem('zenmeter_laser_paired_ports_registry'); } catch (_) { }
      const raw = sessionStorage.getItem('zenmeter_laser_paired_ports_registry');
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  saveDeviceRegistryName(info = {}, index = 0, assignedName = '') {
    if (!assignedName || typeof window === 'undefined') return;
    try {
      const vid = info.usbVendorId || 0;
      const pid = info.usbProductId || 0;
      if (!vid && !pid) return; // Do not register ghost ports with no VID/PID
      const reg = this.getDeviceRegistry();
      const cleanName = assignedName.trim();
      reg[`${vid}_${pid}_${index}`] = cleanName;
      sessionStorage.setItem('zenmeter_laser_paired_ports_registry', JSON.stringify(reg));
    } catch (_) { }
  }

  formatDeviceName(info = {}, index = 0, customLabel = '') {
    const vid = info.usbVendorId || 0;
    const pid = info.usbProductId || 0;
    const reg = this.getDeviceRegistry();
    const registeredName = reg[`${vid}_${pid}_${index}`];

    let baseName = null;
    if (!vid && !pid) baseName = `Communications Port (Port #${index + 1})`;
    else if (vid === 0x10C4) baseName = 'Silicon Labs CP210x USB to UART Bridge';
    else if (vid === 0x0403 && pid === 0x6001) baseName = 'USB Serial Port';
    else if (vid === 0x0403 && pid === 0x6015) baseName = 'FT230X USB Serial Port';
    else if (vid === 0x1A86) baseName = 'CH340 USB Serial Adapter';
    else if (vid === 0x067B) baseName = 'Prolific PL2303 USB Serial';
    else if (vid && pid) baseName = `USB Serial (${vid.toString(16).padStart(4, '0').toUpperCase()}:${pid.toString(16).padStart(4, '0').toUpperCase()})`;
    else baseName = 'USB Serial Port';

    const label = customLabel ? String(customLabel).trim() : (registeredName || '');
    if (label && label.toLowerCase() !== 'usb serial port') {
      if (/^COM\d+$/i.test(label)) {
        return `USB Serial Port (${label.toUpperCase()})`;
      }
      if (label.includes('(') || label.toLowerCase() === baseName.toLowerCase()) {
        return label;
      }
      return `${baseName} (${label})`;
    }
    return baseName.includes('Port #') ? baseName : `${baseName} (Port #${index + 1})`;
  }

  async checkPortStillConnected() {
    if (!this.port) return false;
    if (!this.hasNativeSerial()) return false;
    if (this.port.connected === false) return false;
    try {
      const ports = await navigator.serial.getPorts();
      return ports.some(p => p === this.port && p.connected !== false);
    } catch (e) {
      return false;
    }
  }

  setupDeviceListeners(onConnect, onDisconnect) {
    if (!this.hasNativeSerial()) return () => { };
    const handleConnect = (e) => {
      const port = e.port || e.target;
      if (onConnect) onConnect(port);
    };
    const handleDisconnect = async (e) => {
      const port = e.port || e.target;
      if (!this.port) return;

      let isOurPort = Boolean(this.port === port);
      if (!isOurPort) {
        try {
          const ports = await navigator.serial.getPorts();
          if (!ports.some(p => p === this.port)) {
            isOurPort = true;
          }
        } catch (_) { }
      }

      // STRICT ISOLATION: ONLY disconnect and notify if THIS service's port was unplugged!
      if (isOurPort) {
        await this.disconnect();
        if (onDisconnect) onDisconnect(port);
      }
    };

    try {
      navigator.serial.addEventListener('connect', handleConnect);
      navigator.serial.addEventListener('disconnect', handleDisconnect);
      return () => {
        navigator.serial.removeEventListener('connect', handleConnect);
        navigator.serial.removeEventListener('disconnect', handleDisconnect);
      };
    } catch (e) {
      return () => { };
    }
  }

  async getPairedPorts(customLabel = '') {
    if (!this.hasNativeSerial()) return [];
    try {
      const ports = await navigator.serial.getPorts();
      return (ports || [])
        .filter(p => p && p.connected !== false)
        .map((p, idx) => {
        const info = p.getInfo?.() || {};
        const friendlyName = this.formatDeviceName(info, idx, customLabel);

        const isUsedByOptical = Boolean(
          (webSerialService?.port && (webSerialService.port === p) && webSerialService.connected) ||
          (p.readable !== null && this.port !== p)
        );

        return {
          port: p,
          index: idx,
          info,
          friendlyName,
          isUsedByOptical
        };
      }).filter(p => {
        if (!p.friendlyName) return false;
        const n = p.friendlyName.trim().toLowerCase();
        return (
          n !== '' &&
          n !== 'usb port' &&
          n !== 'optical port' &&
          n !== 'laser port' &&
          n !== 'com port' &&
          n !== 'serial port' &&
          n !== 'none' &&
          !/^usb\s*port(\s*\(\d+\))?$/i.test(n) &&
          !/^laser\s*port(\s*\(\d+\))?$/i.test(n) &&
          !/^optical\s*port(\s*\(\d+\))?$/i.test(n)
        );
      });
    } catch (e) {
      return [];
    }
  }

  subscribe(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  onLog(callback) {
    this.logListeners.add(callback);
    return () => this.logListeners.delete(callback);
  }

  addLog(msg, status = 'INFO') {
    const entry = {
      id: Date.now() + Math.random(),
      time: new Date().toLocaleTimeString(),
      msg,
      status
    };
    this.logListeners.forEach(cb => {
      try { cb(entry); } catch (_) { }
    });
  }

  notify() {
    const status = this.getStatus();
    this.listeners.forEach(cb => {
      try { cb(status); } catch (_) { }
    });
  }

  getStatus() {
    return {
      connected: Boolean(this.port && this.connected),
      portName: this.portName,
      baudRate: 9600
    };
  }

  async autoConnect(serialConfig = {}, preferredPort = null) {
    if (!this.hasNativeSerial()) return null;
    try {
      const ports = await navigator.serial.getPorts();
      if (!ports || ports.length === 0) return null;

      let portToUse = null;
      if (preferredPort) {
        const cleanPref = extractPortIdentifier(preferredPort).toLowerCase();
        portToUse = ports.find((p, idx) => {
          const info = p.getInfo?.() || {};
          const name = this.formatDeviceName(info, idx, serialConfig?.comPortLabel || '');
          return extractPortIdentifier(name).toLowerCase() === cleanPref;
        });
      }
      if (!portToUse && ports.length > 0) {
        portToUse = ports.find(p => p !== webSerialService?.port) || ports[0];
      }
      if (portToUse) {
        return await this.connectPort(portToUse, serialConfig);
      }
    } catch (err) {
      console.warn('[LaserWebSerial] Auto-connect notice:', err.message);
    }
    return null;
  }

  /**
   * Request user to pick a serial port via native browser prompt
   */
  async requestPortAndConnect(serialConfig = {}) {
    if (!this.hasNativeSerial()) {
      throw new Error('Web Serial API is only supported in Google Chrome or Microsoft Edge.');
    }
    try {
      const port = await navigator.serial.requestPort();
      return await this.connectPort(port, serialConfig);
    } catch (err) {
      if (err.name === 'NotFoundError' || (err.message && err.message.toLowerCase().includes('no port selected'))) {
        throw new Error('No serial port selected.');
      }
      throw err;
    }
  }

  /**
   * Connect to a specific port instance with custom serial settings
   */
  async connectPort(portInstance, serialConfig = {}) {
    if (!portInstance) throw new Error('No port instance provided.');

    // 1. Only reject if port is ACTUALLY connected and actively used by Optical Port
    if (webSerialService && webSerialService.port === portInstance && (webSerialService.reading || webSerialService.port?.readable)) {
      throw new Error('This USB port is already in use by Optical Port. Please select another COM port or disconnect Optical Port first.');
    }

    // 2. Check if already connected to this exact port instance
    if (this.port === portInstance && this.connected && portInstance.readable) {
      return {
        success: true,
        connected: true,
        portName: this.portName
      };
    }

    if (this.port && this.port !== portInstance) {
      await this.disconnect();
    }

    this.port = portInstance;
    try {
      const info = portInstance.getInfo?.() || {};
      const portIdx = Number.isInteger(serialConfig?.portIndex) ? serialConfig.portIndex : 0;
      this.portName = this.formatDeviceName(info, portIdx, serialConfig?.comPortLabel || '');
      if (serialConfig?.comPortLabel) {
        this.saveDeviceRegistryName(info, portIdx, this.portName);
      }
    } catch (e) {
      this.portName = 'Laser Port';
    }

    const targetStageId = serialConfig?.stageId || 9;
    const targetStageName = serialConfig?.stageName || `Stage ${targetStageId}`;
    const portRole = serialConfig?.portType || 'Laser Port';

    // Prevent connecting if locked by another stage on this machine
    const lockCheck = hardwarePortLockService.checkLock(this.portName, targetStageId);
    if (lockCheck.isLocked) {
      throw new Error(`Port ${this.portName} is ${lockCheck.message}`);
    }

    const baudRate = Number(serialConfig?.baudRate) || 9600;
    const dataBits = Number(serialConfig?.dataBits) || 8;
    const stopBits = Number(serialConfig?.stopBits) || 1;
    const parity = (serialConfig?.parity || 'none').toLowerCase();

    // 3. Only call open() if not already opened
    if (!portInstance.readable) {
      let openSuccess = false;
      let lastErr = null;

      try {
        await this.port.open({
          baudRate,
          dataBits,
          stopBits,
          parity
        });
        openSuccess = true;
      } catch (errA) {
        if (errA.message && errA.message.toLowerCase().includes('already open')) {
          openSuccess = true;
        } else {
          lastErr = errA;
          console.warn('[LaserWebSerial] Standard open failed, trying baudRate-only fallback:', errA.message);
        }
      }

      if (!openSuccess) {
        try {
          await this.port.open({ baudRate });
          openSuccess = true;
        } catch (errB) {
          if (errB.message && errB.message.toLowerCase().includes('already open')) {
            openSuccess = true;
          } else {
            lastErr = errB;
          }
        }
      }

      if (!openSuccess && !this.port.readable) {
        this.port = null;
        const msg = (lastErr && lastErr.message) ? lastErr.message : 'Unknown error';
        throw new Error(`Unable to open serial port (${msg})`);
      }
    }

    this.connected = true;
    this.rxBuffer = '';

    // Claim exclusive hardware lock across all tabs/stages on this PC
    hardwarePortLockService.claimLock(this.portName, {
      stageId: targetStageId,
      stageName: targetStageName,
      portType: portRole
    });

    this.startReadLoop();
    this.notify();

    this.addLog(`Laser Port connected: ${this.portName} @ 9600 8N1.`, 'SUCCESS');

    return {
      success: true,
      connected: true,
      portName: this.portName
    };
  }

  async connectLocalAgent(portPath, friendlyName, serialConfig = {}) {
    if (!portPath) throw new Error('COM port path is required.');

    this.portName = friendlyName || portPath;
    this.isLocalAgent = true;

    const targetStageId = serialConfig?.stageId || 9;
    const targetStageName = serialConfig?.stageName || `Stage ${targetStageId}`;
    const portRole = serialConfig?.portType || 'Laser Port';

    const lockCheck = hardwarePortLockService.checkLock(this.portName, targetStageId);
    if (lockCheck.isLocked) {
      throw new Error(`Port ${this.portName} is ${lockCheck.message}`);
    }

    await localHardwareAgentService.connect({
      role: 'laser',
      path: portPath,
      friendlyName: this.portName,
      baudRate: Number(serialConfig?.baudRate) || 9600,
      dataBits: Number(serialConfig?.dataBits) || 8,
      parity: (serialConfig?.parity || 'none').toLowerCase(),
      stopBits: Number(serialConfig?.stopBits) || 1,
      dtrRts: false
    });

    this.connected = true;
    this.rxBuffer = '';

    hardwarePortLockService.claimLock(this.portName, {
      stageId: targetStageId,
      stageName: targetStageName,
      portType: portRole
    });

    if (this.unsubscribeAgentRx) this.unsubscribeAgentRx();
    this.unsubscribeAgentRx = localHardwareAgentService.onRx('laser', (msg) => {
      if (!this.connected) return;
      if (msg?.dataText) {
        this.handleIncomingText(msg.dataText);
      }
    });

    this.notify();
    this.addLog(`Laser Port connected via Local Agent: ${this.portName}`, 'SUCCESS');

    return {
      success: true,
      connected: true,
      portName: this.portName,
      source: 'local_agent'
    };
  }

  /**
   * Disconnect port gracefully
   */
  async disconnect(skipAgentCall = false) {
    this.connected = false;
    this.isLaserActive = false;

    if (this.unsubscribeAgentRx) {
      this.unsubscribeAgentRx();
      this.unsubscribeAgentRx = null;
    }

    if (this.isLocalAgent && !skipAgentCall) {
      await localHardwareAgentService.disconnect('laser');
    }
    this.isLocalAgent = false;
    if (this.activePrintSession) {
      try { this.activePrintSession.reject(new Error('Laser port disconnected.')); } catch (_) { }
      this.activePrintSession = null;
    }
    this.notifySession();

    if (this.reader) {
      try {
        await this.reader.cancel();
      } catch (_) { }
      try {
        this.reader.releaseLock();
      } catch (_) { }
      this.reader = null;
    }

    if (this.writer) {
      try {
        this.writer.releaseLock();
      } catch (_) { }
      this.writer = null;
    }

    if (this.port) {
      try {
        await this.port.close();
      } catch (_) { }
      this.port = null;
    }

    if (this.portName) {
      hardwarePortLockService.releaseLock(this.portName);
    }

    this.rxBuffer = '';
    this.notify();
    this.addLog(`Laser Port disconnected.`, 'INFO');
  }

  /**
   * Set active meter data in memory for standby
   */
  setActiveMeter(meterData) {
    if (!meterData) {
      this.activeMeterData = null;
      return;
    }
    this.activeMeterData = {
      meter_serial_no: String(meterData.serialNo || meterData.meter_serial_no || '').trim(),
      imei_no: String(meterData.imeiNo || meterData.imei || '').trim(),
      nic_sr_no: String(meterData.nicSrNo || meterData.nicsrno || '').trim(),
      mm_yyyy: String(meterData.mmYyyy || meterData.mm_yyyy || meterData.mfgDate || '').trim(),
      id: meterData.recordId || meterData.id || null,
      work_id: meterData.workId || meterData.work_id || null
    };
  }

  /**
   * Start Laser Print Session:
   * Sets isLaserActive = true and arms port to respond ONLY when Laser Machine sends queries.
   * Supports both:
   * - Stage 4: 8-Channel queries (ch1_imei, ch1_nic_sr_no, etc.)
   * - Stage 9: Single-meter queries (meter_serial, imei_no, nic_sr_no, mm_yyyy)
   * Does NOT send any data upon start until Laser Machine sends query.
   */
  startLaserSession(meterDataOrChannels, options = {}) {
    this.isLaserActive = true;
    this.rxBuffer = '';

    const channels = Array.isArray(meterDataOrChannels) ? meterDataOrChannels : meterDataOrChannels?.channels;
    if (channels && Array.isArray(channels)) {
      this.activePrintSession = {
        mode: 'multi_channel',
        stage_id: options.stage_id || meterDataOrChannels.stage_id || 4,
        channels: channels,
        sent: {},
        startTime: Date.now()
      };
      this.addLog(`[LASER ARMED] Laser Port (${this.portName}) receiving mode ON. Waiting for Laser queries (ch1_imei, ch1_nic_sr_no, etc.)...`, 'SUCCESS');
      this.notifySession();
      return { success: true, isLaserActive: true, mode: 'multi_channel' };
    }

    const data = meterDataOrChannels || this.activeMeterData;
    if (!data) {
      throw new Error('No meter data provided to start laser session.');
    }
    const serial = String(data.serialNo || data.meter_serial_no || '').trim();
    const imei = String(data.imeiNo || data.imei || '').trim();
    const nic = String(data.nicSrNo || data.nicsrno || '').trim();
    const mmYyyy = String(data.mmYyyy || data.mm_yyyy || data.mfgDate || '').trim();

    this.activePrintSession = {
      mode: 'single_meter',
      stage_id: 9,
      meter_serial_no: serial,
      imei_no: imei,
      nic_sr_no: nic,
      mm_yyyy: mmYyyy,
      sent: { meter_serial: false, imei_no: false, nic_sr_no: false, mm_yyyy: false },
      startTime: Date.now()
    };

    this.addLog(`[LASER ARMED] Laser Port (${this.portName}) waiting for Laser Machine queries (meter_serial/imei_no/nic_sr_no/mm_yyyy)...`, 'SUCCESS');
    this.notifySession();
    return { success: true, isLaserActive: true, mode: 'single_meter' };
  }

  /**
   * Stop Laser Print Session:
   * Stops listening and stops serial output transmission.
   */
  stopLaserSession() {
    this.isLaserActive = false;
    const session = this.activePrintSession;
    const sent = session ? { ...session.sent } : {};
    this.activePrintSession = null;
    this.rxBuffer = '';
    this.addLog(`[LASER STOPPED] Serial communication stopped by operator.`, 'INFO');
    this.notifySession();
    return { success: true, isLaserActive: false, sent };
  }

  /**
   * Start read loop on open port
   */
  async startReadLoop() {
    if (!this.port || !this.port.readable) return;

    const textDecoder = new TextDecoderStream();
    const readableStreamClosed = this.port.readable.pipeTo(textDecoder.writable);
    this.reader = textDecoder.readable.getReader();

    try {
      while (this.connected) {
        const { value, done } = await this.reader.read();
        if (done) break;
        if (value) {
          this.handleIncomingText(value);
        }
      }
    } catch (err) {
      if (this.connected) {
        console.warn('[LaserWebSerial] Read loop error:', err);
      }
    } finally {
      try { this.reader.releaseLock(); } catch (_) { }
      this.reader = null;
    }
  }

  /**
   * Process incoming text chunks from Laser Machine
   * STRICT: ONLY sends response when isLaserActive is true!
   */
  handleIncomingText(str) {
    this.rxBuffer += str;

    // Do NOT send any data when laser session is not active!
    if (!this.isLaserActive || !this.activePrintSession) {
      if (this.rxBuffer.length > 80) this.rxBuffer = this.rxBuffer.slice(-30);
      return;
    }

    const session = this.activePrintSession;

    // A. Multi-channel Stage 4 mode (ch1_imei, ch1_nic_sr_no, ..., ch8_imei, ch8_nic_sr_no)
    if (session.channels && Array.isArray(session.channels)) {
      let match;
      while ((match = this.rxBuffer.match(/ch([1-8])[_\s-]*(imei|nic(?:_sr)?(?:_no)?)/i)) !== null) {
        const fullMatch = match[0];
        const chNum = parseInt(match[1], 10);
        const isImei = /^imei/i.test(match[2]);
        this.rxBuffer = this.rxBuffer.replace(new RegExp(`${match[0]}[?\\r\\n]*`, 'i'), '');

        const chData = session.channels.find(c => Number(c.ch) === chNum || Number(c.channel) === chNum || Number(c.s_no) === chNum);
        const imeiVal = chData && chData.imei ? String(chData.imei).trim() : '';
        const rawNic = chData ? String(chData.nic_sr_no || chData.nic_uuid || '').trim() : '';
        const nicVal = rawNic.replace(/^NIC-ZM-/i, '').trim();

        const hasImei = Boolean(imeiVal && imeiVal !== '-' && imeiVal !== 'null');
        const hasNic = Boolean(nicVal && nicVal !== '-' && nicVal !== 'null');
        const isValid = hasImei && hasNic;

        if (!isValid) {
          this.addLog(`[LASER RX] - ${fullMatch} -> Ignored: Channel ${chNum} incomplete (requires both IMEI and NIC SR NO, not sent)`, 'WARNING');
          continue;
        }

        if (isImei) {
          this.sendResponse(fullMatch, imeiVal, `Channel ${chNum} IMEI`);
          session.sent[`ch${chNum}_imei`] = true;
        } else {
          this.sendResponse(fullMatch, nicVal, `Channel ${chNum} NIC Serial No`);
          session.sent[`ch${chNum}_nic_sr_no`] = true;
        }

        this.notifySession({ chNum, query: fullMatch, value: isImei ? imeiVal : nicVal, sent: session.sent });
      }

      if (this.rxBuffer.length > 80) {
        this.rxBuffer = this.rxBuffer.slice(-30);
      }
      return;
    }

    // B. Single meter Stage 9 mode (meter_serial, imei_no, nic_sr_no, mm_yyyy)
    const data = this.activePrintSession;

    while (/meter_serial/i.test(this.rxBuffer)) {
      this.rxBuffer = this.rxBuffer.replace(/meter_serial/i, '');
      this.sendResponse('meter_serial', data.meter_serial_no, 'Meter Serial No');
    }

    while (/imei_no/i.test(this.rxBuffer)) {
      this.rxBuffer = this.rxBuffer.replace(/imei_no/i, '');
      this.sendResponse('imei_no', data.imei_no, 'IMEI No');
    }

    while (/nic_sr_no/i.test(this.rxBuffer)) {
      this.rxBuffer = this.rxBuffer.replace(/nic_sr_no/i, '');
      this.sendResponse('nic_sr_no', data.nic_sr_no, 'NIC Serial No');
    }

    while (/mm_yyyy/i.test(this.rxBuffer)) {
      this.rxBuffer = this.rxBuffer.replace(/mm_yyyy/i, '');
      this.sendResponse('mm_yyyy', data.mm_yyyy, 'MM/YYYY');
    }

    if (this.rxBuffer.length > 80) {
      this.rxBuffer = this.rxBuffer.slice(-30);
    }
  }

  /**
   * Transmit <value>\r to Laser Machine
   */
  async sendResponse(fieldKey, value, customFieldName = '') {
    const cleanVal = String(value || '').trim();
    const payload = `${cleanVal}\r`;

    if (this.isLocalAgent) {
      try {
        await localHardwareAgentService.writeText('laser', payload);
      } catch (err) {
        console.error('[LaserWebSerial] Local Agent write error:', err);
      }
    } else if (this.port && this.port.writable) {
      try {
        const encoder = new TextEncoder();
        const writer = this.port.writable.getWriter();
        await writer.write(encoder.encode(payload));
        writer.releaseLock();
      } catch (err) {
        console.error('[LaserWebSerial] Write error:', err);
      }
    }

    const fieldLabelMap = {
      meter_serial: 'Meter Serial No',
      imei_no: 'IMEI No',
      nic_sr_no: 'NIC Serial No',
      mm_yyyy: 'MM/YYYY'
    };
    const fieldName = customFieldName || fieldLabelMap[fieldKey] || fieldKey;
    this.addLog(`[LASER RX] - ${fieldKey} (${fieldName} requested)`, 'INFO');
    this.addLog(`[LASER TX] - ${cleanVal}<CR>`, 'SUCCESS');

    if (this.activePrintSession) {
      if (this.activePrintSession.sent && Object.prototype.hasOwnProperty.call(this.activePrintSession.sent, fieldKey)) {
        this.activePrintSession.sent[fieldKey] = true;
      }
      this.notifySession();

      if (
        this.activePrintSession.sent.meter_serial &&
        this.activePrintSession.sent.imei_no &&
        this.activePrintSession.sent.nic_sr_no &&
        this.activePrintSession.sent.mm_yyyy
      ) {
        this.addLog('[LASER ALL SENT] All fields (meter_serial, imei_no, nic_sr_no, mm_yyyy) sent to Laser Machine. Laser marking in progress...', 'SUCCESS');
      }
    }
  }

  /**
   * Arm active print session with timeout
   */
  async armPrintSession(meterData, timeoutMs = 30000) {
    this.setActiveMeter(meterData);
    this.rxBuffer = '';

    return new Promise((resolve, reject) => {
      const session = {
        meter_serial_no: meterData.meter_serial_no || meterData.serialNo,
        imei_no: meterData.imei_no || meterData.imei,
        nic_sr_no: meterData.nic_sr_no || meterData.nicSrNo,
        mm_yyyy: meterData.mm_yyyy || meterData.mmYyyy || meterData.mfgDate,
        sent: { meter_serial: false, imei_no: false, nic_sr_no: false, mm_yyyy: false },
        resolve,
        reject,
        timer: null
      };

      session.timer = setTimeout(() => {
        this.activePrintSession = null;
        const missing = [];
        if (!session.sent.meter_serial) missing.push('meter_serial (Serial No)');
        if (!session.sent.imei_no) missing.push('imei_no (IMEI No)');
        if (!session.sent.nic_sr_no) missing.push('nic_sr_no (NIC Sr.No)');
        if (!session.sent.mm_yyyy) missing.push('mm_yyyy (MM/YYYY)');
        reject(new Error(`Laser marking timed out (${timeoutMs / 1000}s). Missing requests: ${missing.join(', ')}`));
      }, timeoutMs);

      this.activePrintSession = session;

      if (this.rxBuffer.length > 0) {
        this.handleIncomingText('');
      }
    });
  }
}

const laserWebSerialService = new LaserWebSerialService();
if (typeof window !== 'undefined') {
  window.__laserWebSerialService = laserWebSerialService;
}
export default laserWebSerialService;
