const { SerialPort } = require('serialport');

class PcbSerialService {
  constructor() {
    this.port = null;
    this.portName = null;
    this.friendlyName = null;
    this.connected = false;
    this.serialConfig = {
      baudRate: 9600,
      dataBits: 8,
      parity: 'none',
      stopBits: 1
    };
    this.rxBuffer = '';
    this.messages = [];
    this.logs = [];
  }

  addLog(msg, status = 'INFO') {
    const entry = {
      id: Date.now() + Math.random(),
      time: new Date().toLocaleTimeString(),
      msg,
      status
    };
    this.logs.unshift(entry);
    if (this.logs.length > 100) this.logs.length = 100;
    return entry;
  }

  async listPorts() {
    try {
      const list = await SerialPort.list();
      return (list || []).map((p) => ({
        path: p.path,
        friendlyName: p.friendlyName || `${p.path}${p.manufacturer ? ` (${p.manufacturer})` : ''}`,
        manufacturer: p.manufacturer || '',
        vendorId: p.vendorId || '',
        productId: p.productId || ''
      }));
    } catch (err) {
      return [];
    }
  }

  async getStatus({ isLocalhost = false } = {}) {
    const ports = isLocalhost ? await this.listPorts() : [];
    return {
      connected: Boolean(this.connected && this.port && this.port.isOpen),
      port: this.portName,
      friendlyName: this.friendlyName || this.portName,
      baudRate: this.serialConfig.baudRate,
      dataBits: this.serialConfig.dataBits,
      parity: this.serialConfig.parity,
      stopBits: this.serialConfig.stopBits,
      ports,
      source: 'server'
    };
  }

  async connect(portPath, config = {}) {
    if (!portPath) {
      throw new Error('COM port path is required.');
    }

    const match = String(portPath).match(/COM\d+/i);
    const resolvedPath = match ? match[0].toUpperCase() : String(portPath).trim();

    if (this.port && this.port.isOpen) {
      if (this.portName === resolvedPath) {
        return {
          success: true,
          connected: true,
          port: this.portName,
          friendlyName: this.friendlyName || this.portName,
          ...this.serialConfig
        };
      }
      await this.disconnect();
    }

    const baudRate = Number(config.baudRate) || 9600;
    const dataBits = Number(config.dataBits) || 8;
    const parity = String(config.parity || 'none').toLowerCase();
    const stopBits = Number(config.stopBits) || 1;

    this.serialConfig = { baudRate, dataBits, parity, stopBits };

    await new Promise((resolve, reject) => {
      const sp = new SerialPort({
        path: resolvedPath,
        baudRate,
        dataBits,
        parity,
        stopBits,
        autoOpen: false
      });

      sp.on('data', (chunk) => {
        const text = chunk.toString('utf8');
        this.rxBuffer += text;
        const lines = this.rxBuffer.split(/\r?\n/);
        this.rxBuffer = lines.pop() || '';
        for (const rawLine of lines) {
          const clean = rawLine.trim();
          if (clean) {
            console.log(`[PcbSerialService] [RX] ${clean}`);
            this.messages.push({
              id: Date.now() + Math.random(),
              text: clean,
              timestamp: new Date().toISOString()
            });
            if (this.messages.length > 200) this.messages.shift();
            this.addLog(`[PCB RX] ${clean}`, 'INFO');
          }
        }
      });

      sp.on('close', () => {
        if (this.port === sp) {
          this.connected = false;
          this.port = null;
          this.addLog(`PCB Port (${resolvedPath}) disconnected.`, 'INFO');
        }
      });

      sp.on('error', (err) => {
        this.addLog(`PCB Port error: ${err.message}`, 'ERROR');
      });

      sp.open((err) => {
        if (err) {
          return reject(err);
        }
        sp.set({ dtr: true, rts: true }, () => {
          this.port = sp;
          this.portName = resolvedPath;
          this.friendlyName = portPath;
          this.connected = true;
          this.rxBuffer = '';
          this.messages = [];
          console.log(`[PcbSerialService] Connected to ${resolvedPath} @ ${baudRate} ${dataBits}${parity.charAt(0).toUpperCase()}${stopBits} (DTR/RTS=true)`);
          this.addLog(`PCB Port connected on ${resolvedPath} @ ${baudRate} ${dataBits}${parity.charAt(0).toUpperCase()}${stopBits}`, 'SUCCESS');
          resolve();
        });
      });
    });

    return {
      success: true,
      connected: true,
      port: this.portName,
      friendlyName: this.friendlyName || this.portName,
      ...this.serialConfig,
      source: 'server'
    };
  }

  async disconnect() {
    const sp = this.port;
    this.port = null;
    this.connected = false;
    this.rxBuffer = '';
    if (sp && sp.isOpen) {
      await new Promise((resolve) => {
        sp.close(() => resolve());
      });
    }
    this.addLog('PCB Port disconnected.', 'INFO');
    return { success: true, connected: false };
  }

  async sendCommand(command) {
    if (!this.connected || !this.port || !this.port.isOpen) {
      throw new Error('PCB Port is not connected.');
    }
    const clean = String(command || '').trim();
    const payload = clean + '\r\n';
    await new Promise((resolve, reject) => {
      this.port.write(payload, (err) => {
        if (err) return reject(err);
        resolve();
      });
    });
    console.log(`[PcbSerialService] [TX] ${clean}`);
    this.addLog(`[PCB TX] ${clean}`, 'INFO');
    return { success: true, sent: clean };
  }

  consumeMessages() {
    const out = [...this.messages];
    this.messages = [];
    return out;
  }
}

module.exports = new PcbSerialService();
