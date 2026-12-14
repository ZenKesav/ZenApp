const logger = require('../../../../../config/logger.config');

let SerialPort;
try {
  SerialPort = require('serialport').SerialPort;
} catch (e) {
  SerialPort = null;
}

class LaserSerialService {
  constructor() {
    this.activePort = null;
    this.activePortPath = null;
    this.baudRate = 9600;
    this.rxBuffer = '';
    this.activePrintSession = null;
    this.activeMeterData = null;
    this.isLaserActive = false;
    this.ownerDeviceId = null;
    this.ownerTunnelId = null;
    this.ownerIp = null;
  }

  /**
   * List all system COM ports (without filtering out standard RS-232/motherboard ports)
   */
  async listPorts() {
    if (!SerialPort) {
      return [];
    }
    try {
      const ports = await SerialPort.list();
      return ports.map(p => ({
        path: (p.path || '').trim(),
        friendlyName: (p.friendlyName || p.path || '').trim(),
        manufacturer: p.manufacturer || 'Serial Port',
        vendorId: p.vendorId || null,
        productId: p.productId || null,
        pnpId: p.pnpId || null
      }));
    } catch (err) {
      logger.warn('[LaserSerialService] Error listing serial ports:', err.message);
      return [];
    }
  }

  /**
   * Get current Laser Serial COM connection status
   */
  async getStatus(query = {}) {
    const availablePorts = await this.listPorts();
    const isActuallyOpen = Boolean(this.activePort && this.activePort.isOpen);

    const activeCom = (String(this.activePortPath).match(/COM\d+/i) || [])[0]?.toLowerCase();
    const isPhysicallyPresent = this.activePortPath
      ? availablePorts.some(p => {
          const pPath = (p.path || '').toLowerCase();
          const pCom = (pPath.match(/COM\d+/i) || (p.friendlyName || '').match(/COM\d+/i) || [])[0]?.toLowerCase();
          return pPath === this.activePortPath.toLowerCase() || (activeCom && pCom === activeCom);
        })
      : false;

    if ((!isActuallyOpen || !isPhysicallyPresent) && this.activePortPath) {
      const prevPort = this.activePortPath;
      try {
        if (this.activePort && this.activePort.isOpen) {
          this.activePort.close(() => {});
        }
      } catch (_) {}
      this.activePort = null;
      this.activePortPath = null;
      this.ownerDeviceId = null;
      this.ownerTunnelId = null;
      this.ownerIp = null;

      try {
        const { broadcast } = require('../../../../../core/services/socket.service');
        if (broadcast) {
          broadcast('laser.port.disconnected', {
            port: prevPort,
            reason: 'Physical Laser USB cable unplugged'
          });
        }
      } catch (_) {}
    }

    const isConnected = Boolean(this.activePort && this.activePort.isOpen && isPhysicallyPresent);

    const clientDeviceId = query?.deviceId || null;
    if (isConnected && clientDeviceId && !this.ownerDeviceId) {
      this.ownerDeviceId = clientDeviceId;
    }

    return {
      connected: isConnected,
      port: isConnected ? this.activePortPath : null,
      friendlyName: isConnected ? `Laser COM (${this.activePortPath})` : null,
      baudRate: this.baudRate,
      dataBits: 8,
      parity: 'none',
      stopBits: 1,
      ports: availablePorts,
      message: isConnected
        ? `Laser Machine Serial Port connected: ${this.activePortPath} (9600 8N1)`
        : 'Laser Machine Serial COM Port is disconnected.'
    };
  }

  isPortInUse(portPath) {
    if (!this.activePort || !this.activePort.isOpen || !this.activePortPath) return false;
    const p1 = String(this.activePortPath).trim().toUpperCase();
    const p2 = String(portPath).trim().toUpperCase();
    const m1 = p1.match(/COM\d+/i)?.[0] || p1;
    const m2 = p2.match(/COM\d+/i)?.[0] || p2;
    return m1 === m2;
  }

  /**
   * Connect to Laser Machine Serial Port with custom parameters and owner tracking
   */
  async connectPort(portPath, configOrBaud = 9600, ownerInfo = {}) {
    if (!SerialPort) {
      return {
        success: false,
        connected: false,
        message: 'SerialPort library is not available in backend environment.'
      };
    }

    const rawPath = (portPath || '').trim();
    const comMatch = rawPath.match(/COM\d+/i);
    const cleanPath = comMatch ? comMatch[0].toUpperCase() : rawPath;
    if (!cleanPath) {
      return {
        success: false,
        connected: false,
        message: 'Please provide a valid COM port name (e.g. COM6).'
      };
    }

    const opts = typeof configOrBaud === 'object' && configOrBaud !== null
      ? configOrBaud
      : { baudRate: configOrBaud };

    const baudRate = Number(opts.baudRate) || 9600;
    const dataBits = Number(opts.dataBits) || 8;
    const parity = (opts.parity || 'none').toLowerCase();
    const stopBits = Number(opts.stopBits) || 1;
    this.baudRate = baudRate;
    this.dataBits = dataBits;
    this.parity = parity;
    this.stopBits = stopBits;
    this.parityErrorChar = opts.parityErrorChar || "63 ('?')";

    // If already connected to this port, verify owner and return success
    const activeKey = this.activePortPath ? (this.activePortPath.match(/COM\d+/i)?.[0] || this.activePortPath).toUpperCase() : null;
    if (this.activePort && this.activePort.isOpen && (this.activePortPath === cleanPath || activeKey === cleanPath)) {
      this.ownerDeviceId = ownerInfo?.deviceId || this.ownerDeviceId;
      this.ownerTunnelId = ownerInfo?.tunnelId || this.ownerTunnelId;
      this.ownerIp = ownerInfo?.ip || this.ownerIp;
      return {
        success: true,
        connected: true,
        port: this.activePortPath || cleanPath,
        friendlyName: `Laser COM (${this.activePortPath || cleanPath}) (${baudRate} ${dataBits}${parity.toUpperCase().charAt(0)}${stopBits})`,
        message: `Already connected to ${this.activePortPath || cleanPath}`
      };
    }

    // Check if the port is physically present in the system
    const availablePorts = await this.listPorts();
    const isPresent = availablePorts.some(p => p.path.toLowerCase() === cleanPath.toLowerCase());
    if (!isPresent) {
      return {
        success: false,
        connected: false,
        port: cleanPath,
        ports: availablePorts,
        message: `Port ${cleanPath} is not physically connected to the computer.`
      };
    }

    // Mutual exclusion check: Check if DlmsOpticalService is currently using this port
    try {
      const DlmsOpticalService = require('../dlms/dlmsOpticalService');
      if (DlmsOpticalService && DlmsOpticalService.isPortInUse(cleanPath)) {
        return {
          success: false,
          connected: false,
          port: cleanPath,
          ports: availablePorts,
          message: `Port ${cleanPath} is currently connected to Optical Port. Please select a different COM port or disconnect Optical Port first.`
        };
      }
    } catch (_) { }

    // Disconnect any existing port
    await this.disconnectPort();

    return new Promise((resolve) => {
      try {
        const port = new SerialPort({
          path: cleanPath,
          baudRate,
          dataBits,
          parity,
          stopBits,
          autoOpen: false
        });

        port.on('error', (err) => {
          logger.error(`[LaserSerialService] Error on port ${cleanPath}:`, err.message);
          if (this.activePrintSession) {
            this.activePrintSession.addLog(`[LASER ERROR] Serial port error: ${err.message}`, 'ERROR');
          }
        });

        port.on('close', () => {
          logger.warn(`[LaserSerialService] Port ${cleanPath} closed.`);
          if (this.activePortPath === cleanPath) {
            this.activePort = null;
            this.activePortPath = null;
            this.ownerDeviceId = null;
            this.ownerTunnelId = null;
            this.ownerIp = null;
          }
        });

        port.on('data', (chunk) => {
          this.handleIncomingData(chunk);
        });

        port.open((err) => {
          if (err) {
            logger.error(`[LaserSerialService] Failed to open ${cleanPath}:`, err.message);
            resolve({
              success: false,
              connected: false,
              port: cleanPath,
              message: `Unable to open ${cleanPath}: ${err.message}`
            });
            return;
          }

          this.activePort = port;
          this.activePortPath = cleanPath;
          this.ownerDeviceId = ownerInfo?.deviceId || null;
          this.ownerTunnelId = ownerInfo?.tunnelId || null;
          this.ownerIp = ownerInfo?.ip || null;
          this.baudRate = Number(baudRate) || 9600;
          this.rxBuffer = '';

          logger.info(`[LaserSerialService] Successfully connected to Laser Machine on ${cleanPath} @ 9600 8N1 by device=${this.ownerDeviceId}`);
          resolve({
            success: true,
            connected: true,
            port: cleanPath,
            friendlyName: `Laser COM (${cleanPath})`,
            baudRate: this.baudRate,
            message: `Laser Machine Serial Port connected: ${cleanPath} (9600 8N1)`
          });
        });
      } catch (err) {
        logger.error(`[LaserSerialService] Unexpected error connecting ${cleanPath}:`, err.message);
        resolve({
          success: false,
          connected: false,
          message: err.message
        });
      }
    });
  }

  /**
   * Disconnect Laser Machine Serial Port
   */
  async disconnectPort() {
    this.ownerDeviceId = null;
    this.ownerTunnelId = null;
    this.ownerIp = null;
    if (this.activePrintSession) {
      try {
        this.activePrintSession.reject(new Error('Laser print cancelled due to port disconnection.'));
      } catch (_) { }
      this.activePrintSession = null;
    }

    if (!this.activePort) {
      this.activePortPath = null;
      return { success: true, connected: false };
    }

    return new Promise((resolve) => {
      try {
        const portToClose = this.activePort;
        this.activePort = null;
        const prevPath = this.activePortPath;
        this.activePortPath = null;
        this.rxBuffer = '';

        if (portToClose && portToClose.isOpen) {
          portToClose.close(() => {
            logger.info(`[LaserSerialService] Disconnected port ${prevPath}`);
            resolve({ success: true, connected: false, message: `Disconnected port ${prevPath}` });
          });
        } else {
          resolve({ success: true, connected: false });
        }
      } catch (err) {
        logger.warn('[LaserSerialService] Error closing port:', err.message);
        this.activePort = null;
        this.activePortPath = null;
        resolve({ success: true, connected: false });
      }
    });
  }

  /**
   * Cache currently active meter data for instant trigger
   */
  setActiveMeter(meterData) {
    if (!meterData) {
      this.activeMeterData = null;
      return;
    }
    this.activeMeterData = {
      meter_serial_no: String(meterData.meter_serial_no || meterData.serialNo || '').trim(),
      imei_no: String(meterData.imei_no || meterData.imei || '').trim(),
      nic_sr_no: String(meterData.nic_sr_no || meterData.nicsrno || '').trim(),
      mm_yyyy: String(meterData.mm_yyyy || meterData.mmYyyy || '').trim(),
      id: meterData.id || meterData.recordId || null,
      work_id: meterData.work_id || meterData.form_id || null
    };
    logger.info(`[LaserSerialService] Active meter set: Serial=${this.activeMeterData.meter_serial_no}, IMEI=${this.activeMeterData.imei_no}, NIC=${this.activeMeterData.nic_sr_no}, MM/YYYY=${this.activeMeterData.mm_yyyy}`);
  }

  /**
   * Start Laser Print Session:
   * Sets isLaserActive = true and waits for Laser Machine requests over serial port.
   * Supports both:
   * - Stage 4: 8-Channel queries (ch1_imei, ch1_nic_sr_no, ..., ch8_imei, ch8_nic_sr_no)
   * - Stage 9: Single-meter queries (meter_serial, imei_no, nic_sr_no, mm_yyyy)
   * Does NOT send data immediately upon starting. Only responds when Laser Machine asks.
   */
  async startLaserSession({
    meter_serial_no,
    imei_no,
    nic_sr_no,
    mm_yyyy,
    channels,
    stage_id = 9,
    port = null
  }) {
    const targetPort = port || this.activePortPath;
    if (!this.activePort || !this.activePort.isOpen) {
      if (targetPort) {
        const connectRes = await this.connectPort(targetPort);
        if (!connectRes.success || !connectRes.connected) {
          throw new Error(`Laser Machine Serial COM Port (${targetPort}) is not connected. Please connect the Laser COM port first.`);
        }
      } else {
        throw new Error('Laser Machine Serial COM Port is not connected. Please select and connect Laser COM port first.');
      }
    }

    this.rxBuffer = '';

    const logs = [];
    const addLog = (msg, status = 'INFO') => {
      const entry = {
        id: Date.now() + Math.random(),
        time: new Date().toLocaleTimeString(),
        msg,
        status
      };
      logs.push(entry);
      logger.info(`[LaserSerialService] ${msg}`);
      try {
        const { broadcast } = require('../../../../../core/services/socket.service');
        if (broadcast) {
          broadcast('laser.log', { log: msg, status, entry, stage_id });
        }
      } catch (_) {}
    };

    if (channels && Array.isArray(channels)) {
      this.isLaserActive = true;
      addLog(`[LASER ARMED] Laser Port (${this.activePortPath}) receiving mode ON for Stage 4 (8 Channels). Waiting for queries (ch1_imei, ch1_nic_sr_no, etc.)...`, 'SUCCESS');
      this.activePrintSession = {
        mode: 'multi_channel',
        stage_id: 4,
        channels,
        sent: {},
        logs,
        addLog,
        startTime: Date.now()
      };
      if (this.rxBuffer.length > 0) {
        this.evaluateBufferAndRespond();
      }
      return {
        success: true,
        isLaserActive: true,
        port: this.activePortPath,
        mode: 'multi_channel'
      };
    }

    const cleanSerial = String(meter_serial_no || this.activeMeterData?.meter_serial_no || '').trim();
    const cleanImei = String(imei_no || this.activeMeterData?.imei_no || '').trim();
    const cleanNic = String(nic_sr_no || this.activeMeterData?.nic_sr_no || '').trim();
    const cleanMmYyyy = String(mm_yyyy || this.activeMeterData?.mm_yyyy || '').trim();

    if (!cleanSerial || !cleanImei || !cleanNic || !cleanMmYyyy) {
      throw new Error(`Cannot start Laser Print: Missing required parameters (Serial: '${cleanSerial}', IMEI: '${cleanImei}', NIC: '${cleanNic}', MM/YYYY: '${cleanMmYyyy}').`);
    }

    this.isLaserActive = true;

    addLog(`Laser Print session armed on ${this.activePortPath} @ 9600 8N1. Waiting for Laser Machine requests (meter_serial / imei_no / nic_sr_no / mm_yyyy)...`, 'INFO');

    this.activePrintSession = {
      mode: 'single_meter',
      stage_id: 9,
      meter_serial_no: cleanSerial,
      imei_no: cleanImei,
      nic_sr_no: cleanNic,
      mm_yyyy: cleanMmYyyy,
      sent: { meter_serial: false, imei_no: false, nic_sr_no: false, mm_yyyy: false },
      logs,
      addLog,
      startTime: Date.now()
    };

    // If buffer already received any command, evaluate immediately
    if (this.rxBuffer.length > 0) {
      this.evaluateBufferAndRespond();
    }

    return {
      success: true,
      isLaserActive: true,
      port: this.activePortPath,
      message: 'Laser session started. Waiting for Laser Machine requests (meter_serial, imei_no, nic_sr_no, mm_yyyy)...',
      logs
    };
  }

  /**
   * Stop Laser Print Session:
   * Stops listening and stops serial transmission of meter data.
   */
  stopLaserSession() {
    this.isLaserActive = false;
    const session = this.activePrintSession;
    const sent = session ? { ...session.sent } : { meter_serial: false, imei_no: false, nic_sr_no: false, mm_yyyy: false };
    const logs = session?.logs ? [...session.logs] : [];

    if (session && session.addLog) {
      session.addLog(`[LASER STOPPED] Serial communication stopped by operator.`, 'INFO');
    }

    this.activePrintSession = null;
    this.rxBuffer = '';

    logger.info(`[LaserSerialService] Laser print session stopped. Sent status: ${JSON.stringify(sent)}`);

    return {
      success: true,
      isLaserActive: false,
      sent,
      logs
    };
  }

  /**
   * Get current Laser Session status
   */
  getSessionStatus() {
    return {
      connected: Boolean(this.activePort && this.activePort.isOpen),
      port: this.activePortPath,
      isLaserActive: this.isLaserActive,
      sent: this.activePrintSession?.sent || { meter_serial: false, imei_no: false, nic_sr_no: false, mm_yyyy: false },
      logs: this.activePrintSession?.logs || []
    };
  }

  /**
   * Execute Laser Print session:
   * Waits for Laser Machine to send meter_serial, imei_no, nic_sr_no, mm_yyyy requests and responds with:
   * meter_serial -> meter_serial_no<CR>
   * imei_no      -> imei_no<CR>
   * nic_sr_no    -> nic_sr_no<CR>
   * mm_yyyy      -> mm_yyyy<CR>
   * When all 4 fields are fulfilled, resolves the session.
   */
  async executeLaserPrint({
    meter_serial_no,
    imei_no,
    nic_sr_no,
    mm_yyyy,
    port = null,
    timeoutMs = 30000
  }) {
    // 1. Ensure port is connected
    const targetPort = port || this.activePortPath;
    if (!this.activePort || !this.activePort.isOpen) {
      if (targetPort) {
        const connectRes = await this.connectPort(targetPort);
        if (!connectRes.success || !connectRes.connected) {
          throw new Error(`Laser Machine Serial COM Port (${targetPort}) is not connected. Please connect the Laser COM port first.`);
        }
      } else {
        throw new Error('Laser Machine Serial COM Port is not connected. Please select and connect Laser COM port at the top first.');
      }
    }

    const cleanSerial = String(meter_serial_no || '').trim();
    const cleanImei = String(imei_no || '').trim();
    const cleanNic = String(nic_sr_no || '').trim();
    const cleanMmYyyy = String(mm_yyyy || '').trim();

    if (!cleanSerial || !cleanImei || !cleanNic || !cleanMmYyyy) {
      throw new Error(`Cannot execute Laser Print: Missing required parameters (Serial: '${cleanSerial}', IMEI: '${cleanImei}', NIC: '${cleanNic}', MM/YYYY: '${cleanMmYyyy}').`);
    }

    // Cancel any previous session
    if (this.activePrintSession) {
      try {
        this.activePrintSession.reject(new Error('Preempted by new laser print session.'));
      } catch (_) { }
      this.activePrintSession = null;
    }

    this.rxBuffer = '';

    return new Promise((resolve, reject) => {
      const logs = [];
      const addLog = (msg, status = 'INFO') => {
        const entry = {
          id: Date.now() + Math.random(),
          time: new Date().toLocaleTimeString(),
          msg,
          status
        };
        logs.push(entry);
        logger.info(`[LaserSerialService] ${msg}`);
      };

      addLog(`Laser Print session armed on ${this.activePortPath} @ 9600 8N1. Waiting for Laser Machine requests (meter_serial / imei_no / nic_sr_no / mm_yyyy)...`, 'INFO');

      const session = {
        meter_serial_no: cleanSerial,
        imei_no: cleanImei,
        nic_sr_no: cleanNic,
        mm_yyyy: cleanMmYyyy,
        sent: { meter_serial: false, imei_no: false, nic_sr_no: false, mm_yyyy: false },
        logs,
        addLog,
        resolve: null,
        reject: null,
        timer: null
      };

      const finishSession = () => {
        if (session.timer) {
          clearTimeout(session.timer);
          session.timer = null;
        }
        this.activePrintSession = null;
        resolve({
          success: true,
          allSent: true,
          logs: session.logs
        });
      };

      session.timer = setTimeout(() => {
        this.activePrintSession = null;
        const missing = [];
        if (!session.sent.meter_serial) missing.push('meter_serial (Serial No)');
        if (!session.sent.imei_no) missing.push('imei_no (IMEI No)');
        if (!session.sent.nic_sr_no) missing.push('nic_sr_no (NIC Sr.No)');
        if (!session.sent.mm_yyyy) missing.push('mm_yyyy (MM/YYYY)');
        const timeoutMsg = `Laser marking timed out (${timeoutMs / 1000}s). Missing requests from laser machine: ${missing.join(', ')}. Please verify laser machine trigger and connection.`;
        addLog(`[TIMEOUT] ${timeoutMsg}`, 'ERROR');
        reject(new Error(timeoutMsg));
      }, timeoutMs);

      session.finish = finishSession;
      session.reject = (err) => {
        if (session.timer) clearTimeout(session.timer);
        this.activePrintSession = null;
        reject(err);
      };

      this.activePrintSession = session;

      // Also process any data already in rxBuffer
      if (this.rxBuffer.length > 0) {
        this.evaluateBufferAndRespond();
      }
    });
  }

  /**
   * Handle incoming data from Laser Machine Serial Port
   */
  handleIncomingData(chunk) {
    const raw = chunk.toString('ascii');
    this.rxBuffer += raw;
    logger.info(`[LaserSerialService] Raw RX: ${JSON.stringify(raw)}`);

    this.evaluateBufferAndRespond();
  }

  /**
   * Evaluate rxBuffer for commands and respond immediately
   * ONLY responds when isLaserActive is true!
   * Supports:
   * - Stage 4 multi-channel: ch1_imei, ch1_nic_sr_no, etc.
   * - Stage 9 single-meter: meter_serial, imei_no, nic_sr_no, mm_yyyy
   */
  evaluateBufferAndRespond() {
    // When laser is not active, do not send any data!
    if (!this.isLaserActive || !this.activePrintSession) {
      if (this.rxBuffer.length > 80) {
        this.rxBuffer = this.rxBuffer.slice(-30);
      }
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
          if (session.addLog) {
            session.addLog(`[LASER RX] - ${fullMatch} -> Ignored: Channel ${chNum} incomplete (requires both IMEI and NIC SR NO, not sent)`, 'WARNING');
          }
          continue;
        }

        const valueToSend = isImei ? imeiVal : nicVal;
        const fieldDesc = `Channel ${chNum} ${isImei ? 'IMEI' : 'NIC Serial No'}`;
        this.sendResponse(fullMatch, valueToSend, session, fieldDesc);
        session.sent[fullMatch.toLowerCase()] = true;

        try {
          const { broadcast } = require('../../../../../core/services/socket.service');
          if (broadcast) {
            broadcast('laser.channel.sent', { ch: chNum, type: isImei ? 'imei' : 'nic', value: valueToSend });
          }
        } catch (_) {}
      }

      if (this.rxBuffer.length > 80) {
        this.rxBuffer = this.rxBuffer.slice(-30);
      }
      return;
    }

    // B. Single-meter Stage 9 mode (meter_serial, imei_no, nic_sr_no, mm_yyyy)
    while (/meter_serial/i.test(this.rxBuffer)) {
      this.rxBuffer = this.rxBuffer.replace(/meter_serial/i, '');
      this.sendResponse('meter_serial', session.meter_serial_no, session, 'Meter Serial No');
    }

    while (/imei_no/i.test(this.rxBuffer)) {
      this.rxBuffer = this.rxBuffer.replace(/imei_no/i, '');
      this.sendResponse('imei_no', session.imei_no, session, 'IMEI No');
    }

    while (/nic_sr_no/i.test(this.rxBuffer)) {
      this.rxBuffer = this.rxBuffer.replace(/nic_sr_no/i, '');
      this.sendResponse('nic_sr_no', session.nic_sr_no, session, 'NIC Serial No');
    }

    while (/mm_yyyy/i.test(this.rxBuffer)) {
      this.rxBuffer = this.rxBuffer.replace(/mm_yyyy/i, '');
      this.sendResponse('mm_yyyy', session.mm_yyyy, session, 'MM/YYYY');
    }

    // Prevent buffer overflow
    if (this.rxBuffer.length > 80) {
      this.rxBuffer = this.rxBuffer.slice(-30);
    }
  }

  /**
   * Send response to Laser Machine: <value><CR>
   */
  sendResponse(fieldKey, value, session, customFieldName = '') {
    const cleanVal = String(value || '').trim();
    // In Docklight, Send Sequence ends with <CR> (\r, ASCII 0x0D)
    const payload = `${cleanVal}\r`;

    if (this.activePort && this.activePort.isOpen) {
      try {
        this.activePort.write(payload, (err) => {
          if (err) {
            logger.error(`[LaserSerialService] Write error for ${fieldKey}:`, err.message);
          }
        });
      } catch (err) {
        logger.error(`[LaserSerialService] Exception writing to port:`, err.message);
      }
    }

    const fieldLabelMap = {
      meter_serial: 'Meter Serial No',
      imei_no: 'IMEI No',
      nic_sr_no: 'NIC Serial No',
      mm_yyyy: 'MM/YYYY'
    };
    const fieldName = customFieldName || fieldLabelMap[fieldKey] || fieldKey;

    if (session.addLog) {
      session.addLog(`[LASER RX] - ${fieldKey} (${fieldName} requested)`, 'INFO');
      session.addLog(`[LASER TX] - ${cleanVal}<CR>`, 'SUCCESS');
    }

    if (session.sent && Object.prototype.hasOwnProperty.call(session.sent, fieldKey)) {
      session.sent[fieldKey] = true;
    }

    // If active print session and all 4 parameters have been sent, complete print!
    if (
      this.activePrintSession &&
      session.sent.meter_serial &&
      session.sent.imei_no &&
      session.sent.nic_sr_no &&
      session.sent.mm_yyyy
    ) {
      if (session.addLog) {
        session.addLog('[LASER PRINT COMPLETE] All fields (meter_serial, imei_no, nic_sr_no, mm_yyyy) sent to Laser Machine. Updating database...', 'SUCCESS');
      }
      setTimeout(() => {
        if (session.finish) session.finish();
      }, 100);
    }
  }

  /**
   * Simulate incoming query from Laser Machine (e.g. for testing via UI or API)
   */
  simulateIncomingQuery(cmd) {
    const upper = String(cmd || '').trim().toUpperCase();
    if (upper === 'ALL') {
      if (this.activePrintSession?.channels) {
        this.activePrintSession.channels.forEach((c, idx) => {
          setTimeout(() => this.handleIncomingData(Buffer.from(`ch${idx + 1}_imei`)), idx * 300);
          setTimeout(() => this.handleIncomingData(Buffer.from(`ch${idx + 1}_nic_sr_no`)), idx * 300 + 150);
        });
        return { success: true, simulated: 'Stage 4 all channels' };
      }
      this.handleIncomingData(Buffer.from('meter_serial'));
      setTimeout(() => this.handleIncomingData(Buffer.from('imei_no')), 250);
      setTimeout(() => this.handleIncomingData(Buffer.from('nic_sr_no')), 500);
      setTimeout(() => this.handleIncomingData(Buffer.from('mm_yyyy')), 750);
      return { success: true, simulated: ['meter_serial', 'imei_no', 'nic_sr_no', 'mm_yyyy'] };
    }

    this.handleIncomingData(Buffer.from(cmd));
    return { success: true, simulated: [cmd] };
  }
}

// Export singleton instance
module.exports = new LaserSerialService();
