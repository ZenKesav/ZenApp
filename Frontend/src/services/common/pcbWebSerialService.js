import hardwarePortLockService from './hardwarePortLockService';
import localHardwareAgentService from './localHardwareAgentService';
import { stage09Service } from '../stages/stage09.service';

/**
 * PcbWebSerialService
 * Handles serial communication with the Stage 9 PCB Controller (Relays + DI-01 / DI-02).
 * Supports:
 *  - Local Hardware Agent (role: 'pcb')
 *  - Browser Web Serial API
 *  - Server Backend COM Port (via stage09Service)
 *
 * Line-terminated ASCII protocol (default 9600 8-N-1).
 */
class PcbWebSerialService {
  constructor() {
    this.port = null;
    this.reader = null;
    this.writer = null;
    this.connected = false;
    this.portName = '';
    this.source = 'disconnected'; // 'local_agent' | 'client_webserial' | 'server'
    this.rxBuffer = '';
    this.messageListeners = new Set();
    this.statusListeners = new Set();
    this.logListeners = new Set();
    this.unsubscribeAgentRx = null;
    this.serverPollTimer = null;
  }

  hasNativeSerial() {
    return typeof window !== 'undefined' && 'serial' in navigator;
  }

  async checkPortStillConnected() {
    if (!this.port) return false;
    if (!this.hasNativeSerial()) return false;
    if (this.port.connected === false) return false;
    try {
      const ports = await navigator.serial.getPorts();
      return ports.some(p => p === this.port && p.connected !== false);
    } catch (_) {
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
          if (!ports.some(p => p === this.port && p.connected !== false)) {
            isOurPort = true;
          }
        } catch (_) { }
      }

      if (isOurPort) {
        await this.disconnect();
        if (onDisconnect) onDisconnect(port);
      }
    };

    try {
      navigator.serial.addEventListener('connect', handleConnect);
      navigator.serial.addEventListener('disconnect', handleDisconnect);
    } catch (_) { }

    return () => {
      try {
        navigator.serial.removeEventListener('connect', handleConnect);
        navigator.serial.removeEventListener('disconnect', handleDisconnect);
      } catch (_) { }
    };
  }

  onMessage(cb) {
    this.messageListeners.add(cb);
    return () => this.messageListeners.delete(cb);
  }

  onStatus(cb) {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }

  onLog(cb) {
    this.logListeners.add(cb);
    return () => this.logListeners.delete(cb);
  }

  notifyStatus() {
    const payload = {
      connected: this.connected,
      portName: this.portName,
      source: this.source
    };
    this.statusListeners.forEach((cb) => {
      try { cb(payload); } catch (_) { }
    });
  }

  addLog(msg, status = 'INFO') {
    this.logListeners.forEach((cb) => {
      try { cb(msg, status); } catch (_) { }
    });
  }

  emitLine(line) {
    const clean = String(line || '').trim();
    if (!clean) return;
    this.addLog(`[PCB RX] ${clean}`, 'INFO');
    this.messageListeners.forEach((cb) => {
      try { cb(clean); } catch (_) { }
    });
  }

  handleIncomingChunk(text) {
    if (!text) return;
    this.rxBuffer += String(text);
    const parts = this.rxBuffer.split(/\r?\n/);
    this.rxBuffer = parts.pop() || '';
    for (const part of parts) {
      const clean = part.trim();
      if (clean) {
        this.emitLine(clean);
      }
    }
  }

  async connectLocalAgent(portPath, friendlyName, serialConfig = {}) {
    if (!portPath) throw new Error('COM port path is required.');

    const displayName = friendlyName || portPath;
    const targetStageId = serialConfig?.stageId || 9;
    const targetStageName = serialConfig?.stageName || `Stage ${targetStageId}`;

    const lockCheck = hardwarePortLockService.checkLock(displayName, targetStageId);
    if (lockCheck.isLocked) {
      throw new Error(`Port ${displayName} is ${lockCheck.message}`);
    }

    await localHardwareAgentService.connect({
      role: 'pcb',
      path: portPath,
      friendlyName: displayName,
      baudRate: Number(serialConfig?.baudRate) || 9600,
      dataBits: Number(serialConfig?.dataBits) || 8,
      parity: String(serialConfig?.parity || 'none').toLowerCase(),
      stopBits: Number(serialConfig?.stopBits) || 1,
      dtrRts: true
    });

    this.portName = displayName;
    this.source = 'local_agent';
    this.connected = true;
    this.rxBuffer = '';

    hardwarePortLockService.claimLock(displayName, {
      stageId: targetStageId,
      stageName: targetStageName,
      portType: 'PCB Port'
    });

    if (this.unsubscribeAgentRx) this.unsubscribeAgentRx();
    this.unsubscribeAgentRx = localHardwareAgentService.onRx('pcb', (msg) => {
      if (!this.connected) return;
      if (msg?.dataText) {
        this.handleIncomingChunk(msg.dataText);
      }
    });

    this.notifyStatus();
    this.addLog(`PCB Port connected via Local Agent: ${displayName}`, 'SUCCESS');

    return {
      success: true,
      connected: true,
      portName: displayName,
      source: 'local_agent'
    };
  }

  async connectWebSerial(portObj, friendlyName, serialConfig = {}) {
    if (!this.hasNativeSerial()) {
      throw new Error('Web Serial API is not supported in this browser.');
    }
    const targetPort = portObj || (await navigator.serial.requestPort());
    if (!targetPort) {
      throw new Error('No serial port selected.');
    }

    const displayName = friendlyName || 'PCB Serial Port';
    const targetStageId = serialConfig?.stageId || 9;
    const targetStageName = serialConfig?.stageName || `Stage ${targetStageId}`;

    const lockCheck = hardwarePortLockService.checkLock(displayName, targetStageId);
    if (lockCheck.isLocked) {
      throw new Error(`Port ${displayName} is ${lockCheck.message}`);
    }

    const baudRate = Number(serialConfig?.baudRate) || 9600;
    const dataBits = Number(serialConfig?.dataBits) || 8;
    const parity = String(serialConfig?.parity || 'none').toLowerCase();
    const stopBits = Number(serialConfig?.stopBits) || 1;

    if (!targetPort.readable) {
      try {
        await targetPort.open({ baudRate, dataBits, parity, stopBits });
      } catch (err) {
        if (!String(err?.message || '').toLowerCase().includes('already open')) {
          await targetPort.open({ baudRate });
        }
      }
    }

    this.port = targetPort;
    try {
      await this.port.setSignals({ dataTerminalReady: true, requestToSend: true });
    } catch (_) { }
    this.portName = displayName;
    this.source = 'client_webserial';
    this.connected = true;
    this.rxBuffer = '';

    hardwarePortLockService.claimLock(displayName, {
      stageId: targetStageId,
      stageName: targetStageName,
      portType: 'PCB Port'
    });

    this.startWebSerialReadLoop();
    this.notifyStatus();
    this.addLog(`PCB Port connected via WebSerial: ${displayName}`, 'SUCCESS');

    return {
      success: true,
      connected: true,
      portName: displayName,
      source: 'client_webserial'
    };
  }

  async connectServerPort(portPath, friendlyName, serialConfig = {}) {
    const res = await stage09Service.connectPcbPort({
      port: portPath,
      baudRate: Number(serialConfig?.baudRate) || 9600,
      dataBits: Number(serialConfig?.dataBits) || 8,
      parity: String(serialConfig?.parity || 'none').toLowerCase(),
      stopBits: Number(serialConfig?.stopBits) || 1
    });

    if (!res || !res.success) {
      throw new Error(res?.message || 'Failed to connect PCB Port on server.');
    }

    const displayName = friendlyName || res.friendlyName || res.port || portPath;
    this.portName = displayName;
    this.source = 'server';
    this.connected = true;
    this.rxBuffer = '';

    this.startServerPolling();
    this.notifyStatus();
    this.addLog(`PCB Port connected on server: ${displayName}`, 'SUCCESS');

    return {
      success: true,
      connected: true,
      portName: displayName,
      source: 'server'
    };
  }

  async startWebSerialReadLoop() {
    if (!this.port || !this.port.readable || this.port.readable.locked || this.reader) return;
    const decoder = new TextDecoder();
    try {
      this.reader = this.port.readable.getReader();
      while (this.connected && this.reader) {
        const { value, done } = await this.reader.read();
        if (done) break;
        if (value) {
          this.handleIncomingChunk(decoder.decode(value, { stream: true }));
        }
      }
    } catch (err) {
      if (this.connected) {
        this.addLog(`PCB WebSerial read error: ${err.message}`, 'ERROR');
      }
    } finally {
      if (this.reader) {
        try { this.reader.releaseLock(); } catch (_) { }
        this.reader = null;
      }
    }
  }

  startServerPolling() {
    this.stopServerPolling();
    this.serverPollTimer = setInterval(async () => {
      if (!this.connected || this.source !== 'server') return;
      try {
        const res = await stage09Service.getPcbMessages();
        if (res && Array.isArray(res.messages)) {
          for (const msg of res.messages) {
            if (msg?.text) {
              this.emitLine(msg.text);
            }
          }
        }
        if (res && res.connected === false) {
          await this.disconnect(true);
        }
      } catch (_) { }
    }, 300);
  }

  stopServerPolling() {
    if (this.serverPollTimer) {
      clearInterval(this.serverPollTimer);
      this.serverPollTimer = null;
    }
  }

  async sendCommand(command) {
    if (!this.connected) {
      throw new Error('PCB Port is not connected.');
    }
    const clean = String(command || '').trim();
    const payload = `${clean}\r\n`;

    if (this.source === 'local_agent') {
      await localHardwareAgentService.writeText('pcb', payload);
    } else if (this.source === 'client_webserial') {
      if (!this.port || !this.port.writable) {
        throw new Error('PCB WebSerial port is not writable.');
      }
      const writer = this.port.writable.getWriter();
      try {
        await writer.write(new TextEncoder().encode(payload));
      } finally {
        writer.releaseLock();
      }
    } else if (this.source === 'server') {
      await stage09Service.sendPcbCommand({ command: clean });
    }

    this.addLog(`[PCB TX] ${clean}`, 'INFO');
    return true;
  }

  async disconnect(skipRemoteCall = false) {
    const prevSource = this.source;
    const prevPortName = this.portName;

    this.connected = false;
    this.source = 'disconnected';
    this.rxBuffer = '';
    this.stopServerPolling();

    if (this.unsubscribeAgentRx) {
      this.unsubscribeAgentRx();
      this.unsubscribeAgentRx = null;
    }

    if (prevSource === 'local_agent' && !skipRemoteCall) {
      await localHardwareAgentService.disconnect('pcb');
    } else if (prevSource === 'server' && !skipRemoteCall) {
      try { await stage09Service.disconnectPcbPort(); } catch (_) { }
    }

    if (this.reader) {
      try { await this.reader.cancel(); } catch (_) { }
      try { this.reader.releaseLock(); } catch (_) { }
      this.reader = null;
    }

    if (this.port) {
      try { await this.port.close(); } catch (_) { }
      this.port = null;
    }

    if (prevPortName) {
      hardwarePortLockService.releaseLock(prevPortName);
    }

    this.portName = '';
    this.notifyStatus();
    this.addLog('PCB Port disconnected.', 'INFO');
  }
}

const pcbWebSerialService = new PcbWebSerialService();
export default pcbWebSerialService;
