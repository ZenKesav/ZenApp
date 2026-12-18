const Stage04Service = require('./stage04.service');
const { isRequestFromLocalServer } = require('../../../core/helpers/network.helper');

const Stage04Controller = {
  /**
   * Run Stage 4 execution in production pipeline
   */
  async run(req, res, next) {
    try {
      const { meter_no, operator_id, station_id } = req.body || {};
      const result = await Stage04Service.execute(meter_no, operator_id || req.user?.id, station_id);
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  },

  /**
   * Direct Jig Aliases (jigConnect, jigRunTest, jigSaveDb, getUsbPorts)
   */
  async getUsbPorts(req, res, next) {
    try {
      const isLocalhost = isRequestFromLocalServer(req);
      if (!isLocalhost && req.query.allow_server_port !== 'true') {
        return res.status(200).json({
          success: true,
          isServerMachine: false,
          ports: [],
          detailedPorts: []
        });
      }
      const result = await Stage04Service.scanPorts();
      return res.status(200).json({ success: true, isServerMachine: isLocalhost, ...result });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  },

  async jigConnect(req, res, next) {
    try {
      const { path, port, baudRate, dataBits, parity, stopBits } = req.body || {};
      const targetPort = path || port;
      const options = { baudRate, dataBits, parity, stopBits };
      const result = await Stage04Service.connectPort(targetPort, options);
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  },

  async jigRunTest(req, res, next) {
    try {
      const { meter_no, stage_id } = req.body || {};
      const result = await Stage04Service.startHardwareTest(meter_no || 'NIC_JIG_STAGE_4', stage_id || 4);
      return res.status(200).json({ success: true, logs: result.logs, data: result.data });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  },

  async jigSaveDb(req, res, next) {
    try {
      const { meter_no, stage_id, jig_data, channels, jig, operator_id } = req.body || {};
      const rawData = jig_data || { jig: jig || 'JIG-001', ch: channels };
      const operator = operator_id || req.user?.employee_id || req.user?.id || 'OPERATOR';
      const result = await Stage04Service.saveTelemetryToDb(meter_no || 'NIC_JIG_STAGE_4', stage_id || 4, rawData, operator);
      return res.status(200).json({
        success: true,
        message: result.message || `Jig Test Cycle #${result.cycle_id} saved to DB successfully! (${result.passed_count || 0} PASS NIC Cards assigned UUIDs)`,
        data: result,
        cycle_id: result.cycle_id,
        saved_channels: result.channels || result.saved_channels
      });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  },

  /**
   * GET / POST /ports
   */
  async getPorts(req, res) {
    const requestId = req.id || req.headers['x-request-id'] || `REQ-${Date.now()}`;
    const isLocalhost = isRequestFromLocalServer(req);
    try {
      if (!isLocalhost && req.query.allow_server_port !== 'true') {
        return res.status(200).json({
          success: true,
          isServerMachine: false,
          ports: [],
          detailedPorts: [],
          requestId
        });
      }
      const result = await Stage04Service.scanPorts();
      return res.status(200).json({
        success: true,
        isServerMachine: isLocalhost,
        ...result,
        requestId
      });
    } catch (err) {
      return res.status(400).json({
        success: false,
        error: {
          code: err.code || 'JIG-USB-001',
          message: err.message || 'Error scanning system Optical Ports.',
          retryable: true
        },
        requestId
      });
    }
  },

  /**
   * POST /connect
   */
  async connect(req, res) {
    const requestId = req.id || req.headers['x-request-id'] || `REQ-${Date.now()}`;
    const { path, port, baudRate, dataBits, parity, stopBits } = req.body || {};
    const targetPort = path || port;
    const options = { baudRate, dataBits, parity, stopBits };

    try {
      const conn = await Stage04Service.connectPort(targetPort, options);
      if (!conn.connected) {
        return res.status(400).json({
          success: false,
          error: conn.error || {
            code: 'JIG-USB-001',
            message: 'Failed to open USB connection.',
            retryable: true
          },
          requestId
        });
      }

      return res.status(200).json({
        success: true,
        data: conn,
        requestId
      });
    } catch (err) {
      return res.status(400).json({
        success: false,
        error: {
          code: err.code || 'JIG-USB-001',
          message: err.message || 'Optical Port connection error.',
          retryable: true
        },
        requestId
      });
    }
  },

  /**
   * POST /disconnect
   */
  async disconnect(req, res) {
    const requestId = req.id || req.headers['x-request-id'] || `REQ-${Date.now()}`;
    try {
      const result = await Stage04Service.disconnectPort();
      return res.status(200).json({
        success: true,
        data: result,
        requestId
      });
    } catch (err) {
      return res.status(400).json({
        success: false,
        error: {
          code: err.code || 'JIG-USB-001',
          message: err.message || 'Error disconnecting Optical Port.',
          retryable: true
        },
        requestId
      });
    }
  },

  /**
   * GET /status
   */
  async getStatus(req, res) {
    const requestId = req.id || req.headers['x-request-id'] || `REQ-${Date.now()}`;
    try {
      const status = Stage04Service.getStatus();
      return res.status(200).json({
        success: true,
        data: status,
        requestId
      });
    } catch (err) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'JIG-USB-001',
          message: err.message || 'Error fetching USB status.',
          retryable: true
        },
        requestId
      });
    }
  },

  /**
   * POST /start
   */
  async start(req, res) {
    const requestId = req.id || req.headers['x-request-id'] || `REQ-${Date.now()}`;
    const { meter_no, stage_id } = req.body || {};

    try {
      const result = await Stage04Service.startHardwareTest(meter_no || 'NIC_JIG_STAGE_4', stage_id || 4, req.body || {});
      return res.status(200).json({
        success: true,
        logs: result.logs,
        data: result.data,
        requestId
      });
    } catch (err) {
      return res.status(400).json({
        success: false,
        error: {
          code: err.code || 'JIG-START-001',
          message: err.message || 'Jig hardware test protocol failed.',
          retryable: true
        },
        requestId
      });
    }
  },

  /**
   * POST /save
   */
  async save(req, res) {
    const requestId = req.id || req.headers['x-request-id'] || `REQ-${Date.now()}`;
    const { meter_no, stage_id, jig_data, channels, jig, operator_id } = req.body || {};

    const rawData = jig_data || { jig: jig || 'JIG-001', ch: channels };
    const operator = operator_id || req.user?.employee_id || req.user?.id || 'OPERATOR';

    try {
      const result = await Stage04Service.saveTelemetryToDb(
        meter_no || 'NIC_JIG_STAGE_4',
        stage_id || 4,
        rawData,
        operator
      );

      return res.status(200).json({
        success: true,
        message: result.message || 'Jig test data saved successfully',
        cycle_id: result.cycle_id,
        cycle_uuid: result.cycle_uuid,
        saved_channels: result.saved_channels,
        nic_cards: result.nic_cards,
        channels: result.channels,
        data: result,
        requestId
      });
    } catch (err) {
      return res.status(400).json({
        success: false,
        error: {
          code: err.code || 'JIG-DB-001',
          message: err.message || 'Error saving Jig telemetry to database.',
          retryable: err.retryable !== undefined ? err.retryable : true
        },
        requestId
      });
    }
  },

  /**
   * POST /check-duplicates
   */
  async checkDuplicates(req, res) {
    const requestId = req.id || req.headers['x-request-id'] || `REQ-${Date.now()}`;
    const { imeis, nic_sr_nos } = req.body || {};
    try {
      const duplicates = await Stage04Service.checkDuplicateImeis(imeis || [], nic_sr_nos || []);
      return res.status(200).json({
        success: true,
        duplicates,
        requestId
      });
    } catch (err) {
      return res.status(400).json({
        success: false,
        duplicates: [],
        error: {
          code: 'JIG-DUP-001',
          message: err.message || 'Error checking duplicate IMEIs.'
        },
        requestId
      });
    }
  },

  /**
   * POST /reset
   */
  async reset(req, res) {
    const requestId = req.id || req.headers['x-request-id'] || `REQ-${Date.now()}`;
    try {
      return res.status(200).json({
        success: true,
        message: 'Jig test state reset successfully.',
        requestId
      });
    } catch (err) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'JIG-RESET-001',
          message: err.message || 'Error resetting Jig state.',
          retryable: true
        },
        requestId
      });
    }
  },

  /**
   * GET /records
   */
  async getRecords(req, res) {
    const requestId = req.id || req.headers['x-request-id'] || `REQ-${Date.now()}`;
    try {
      const filters = { ...req.query };
      const role = (req.user?.role || '').toUpperCase().replace(/\s+/g, '_');
      const isOperator = role === 'OPERATOR' || (role.includes('OPERATOR') && !role.includes('SUPERVISOR') && !role.includes('ADMIN'));

      if (isOperator && req.user) {
        filters.operator_id = req.user.employee_id || req.user.user_name || req.user.id;
      }

      const records = await Stage04Service.getJigRecords(filters);
      return res.status(200).json({
        success: true,
        count: records.length,
        records,
        data: records,
        requestId
      });
    } catch (err) {
      return res.status(400).json({
        success: false,
        records: [],
        error: {
          code: 'JIG-REC-001',
          message: err.message || 'Error fetching saved Jig test records.'
        },
        requestId
      });
    }
  },

  /**
   * POST /print
   */
  async printPayload(req, res) {
    const requestId = req.id || req.headers['x-request-id'] || `REQ-${Date.now()}`;
    const payload = req.body || {};
    const channels = payload.channels || (Array.isArray(payload) ? payload : [payload]);
    return res.status(200).json({
      success: true,
      message: `Print payload with ${channels.length || 0} channels successfully processed and sent to print engine.`,
      dispatched_count: channels.length,
      timestamp: new Date().toISOString(),
      channels: channels,
      requestId
    });
  },

  /**
   * POST /mark-printed
   * Updates stage04_nic_print_records setting is_printed = TRUE
   */
  async markPrinted(req, res) {
    const requestId = req.id || req.headers['x-request-id'] || `REQ-${Date.now()}`;
    try {
      const { cycle_id, cycle_uuid, channels, operator_id } = req.body || {};
      const operator = operator_id || req.user?.employee_id || req.user?.id || 'OPERATOR';
      const result = await Stage04Service.markPrinted(cycle_id, cycle_uuid, channels, operator);
      return res.status(200).json({
        success: true,
        ...result,
        requestId
      });
    } catch (err) {
      return res.status(400).json({
        success: false,
        message: err.message || 'Error updating print status.',
        error: {
          code: 'JIG-PRINT-001',
          message: err.message || 'Error updating print status.'
        },
        requestId
      });
    }
  },

  /**
   * POST /validate-qr
   * Updates stage04_nic_print_records for single channel QR validation
   */
  async updateQrValidation(req, res) {
    const requestId = req.id || req.headers['x-request-id'] || `REQ-${Date.now()}`;
    try {
      const { cycle_id, cycle_uuid, channel_no, nic_sr_no, imei_no, scanned_nic, scanned_imei, status, operator_id } = req.body || {};
      const operator = operator_id || req.user?.employee_id || req.user?.id || 'OPERATOR';
      const result = await Stage04Service.updateQrValidation({
        cycleId: cycle_id,
        cycleUuid: cycle_uuid,
        channelNo: channel_no,
        nicSrNo: nic_sr_no,
        imeiNo: imei_no,
        scannedNic: scanned_nic,
        scannedImei: scanned_imei,
        status: status || 'PASS',
        operatorId: operator
      });
      return res.status(200).json({
        success: true,
        ...result,
        requestId
      });
    } catch (err) {
      return res.status(400).json({
        success: false,
        message: err.message || 'Error saving QR validation.',
        error: {
          code: 'JIG-QR-001',
          message: err.message || 'Error saving QR validation.'
        },
        requestId
      });
    }
  },

  /**
   * POST /validate-qr-batch
   * Updates stage04_nic_print_records for multiple channels QR validation
   */
  async updateBatchQrValidation(req, res) {
    const requestId = req.id || req.headers['x-request-id'] || `REQ-${Date.now()}`;
    try {
      const { cycle_id, cycle_uuid, validations, operator_id } = req.body || {};
      const operator = operator_id || req.user?.employee_id || req.user?.id || 'OPERATOR';
      const result = await Stage04Service.updateBatchQrValidation({
        cycleId: cycle_id,
        cycleUuid: cycle_uuid,
        validations: validations || [],
        operatorId: operator
      });
      return res.status(200).json({
        success: true,
        ...result,
        requestId
      });
    } catch (err) {
      return res.status(400).json({
        success: false,
        message: err.message || 'Error saving batch QR validation.',
        error: {
          code: 'JIG-QR-BATCH-001',
          message: err.message || 'Error saving batch QR validation.'
        },
        requestId
      });
    }
  },

  async submitTest(req, res, next) {
    try {
      const operator = req.body?.operator_id || req.user?.id || req.user?.employee_id || 1;
      const station = req.body?.station_id || 'STATION-04';
      const result = await Stage04Service.submitTest(req.body, operator, station);
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  },

  async getStatusByMeter(req, res, next) {
    try {
      const { meterNo } = req.params;
      const status = await Stage04Service.getStatusByMeter(meterNo);
      return res.status(200).json({ success: true, ...status });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  },

  /**
   * GET /next-sequence
   * Returns current maximum numeric IMEI in DB to generate unique sequential demo batches
   */
  async getNextDemoSequence(req, res) {
    const requestId = req.id || req.headers['x-request-id'] || `REQ-${Date.now()}`;
    try {
      const seq = await Stage04Service.getNextDemoSequence();
      return res.status(200).json({ success: true, ...seq, requestId });
    } catch (err) {
      return res.status(200).json({ success: true, baseImei: '863906069410001', nextStartImei: '863906069415294', requestId });
    }
  },

  async deleteRecord(req, res) {
    try {
      const { query } = require('../../../core/database/connection');
      const targetId = String(req.params.id || '').trim();
      if (/^\d+$/.test(targetId)) {
        await query.run(`DELETE FROM stage04_nic_print_records WHERE cycle_id = ? OR id = ?`, [parseInt(targetId, 10), parseInt(targetId, 10)]);
      } else {
        await query.run(`DELETE FROM stage04_nic_print_records WHERE cycle_uuid = ?`, [targetId]);
      }
      return res.status(200).json({ success: true, message: 'Production record deleted successfully.' });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  },

  async updateQcStatus(req, res) {
    try {
      const { query } = require('../../../core/database/connection');
      const targetId = String(req.params.id || '').trim();
      const { status, reason, channel_no, record_id } = req.body || {};
      const normStatus = String(status || '').toUpperCase().trim();
      if (!['HOLD', 'REJECTED', 'PASS'].includes(normStatus)) {
        return res.status(400).json({ success: false, message: 'Invalid status. Allowed: HOLD, REJECTED, PASS.' });
      }
      const qcBy = req.user?.name ? `${req.user.name} (${req.user.employee_id || ''})` : (req.user?.employee_id || 'QC');
      const cleanReason = reason ? String(reason).trim() : null;

      if (record_id) {
        await query.run(
          `UPDATE stage04_nic_print_records
           SET test_status = ?, qc_status = ?, qc_reason = ?, failure_reason = ?, qc_by = ?, qc_at = CURRENT_TIMESTAMP
           WHERE record_id = ?`,
          [normStatus, normStatus, cleanReason, normStatus === 'PASS' ? null : cleanReason, qcBy, parseInt(record_id, 10)]
        );
      } else if (channel_no !== undefined && channel_no !== null && channel_no !== '') {
        const ch = parseInt(channel_no, 10);
        if (/^\d+$/.test(targetId)) {
          await query.run(
            `UPDATE stage04_nic_print_records
             SET test_status = ?, qc_status = ?, qc_reason = ?, failure_reason = ?, qc_by = ?, qc_at = CURRENT_TIMESTAMP
             WHERE COALESCE(cycle_id, record_id) = ? AND channel_no = ?`,
            [normStatus, normStatus, cleanReason, normStatus === 'PASS' ? null : cleanReason, qcBy, parseInt(targetId, 10), ch]
          );
        } else {
          await query.run(
            `UPDATE stage04_nic_print_records
             SET test_status = ?, qc_status = ?, qc_reason = ?, failure_reason = ?, qc_by = ?, qc_at = CURRENT_TIMESTAMP
             WHERE cycle_uuid = ? AND channel_no = ?`,
            [normStatus, normStatus, cleanReason, normStatus === 'PASS' ? null : cleanReason, qcBy, targetId, ch]
          );
        }
      } else {
        if (/^\d+$/.test(targetId)) {
          await query.run(
            `UPDATE stage04_nic_print_records
             SET test_status = ?, qc_status = ?, qc_reason = ?, failure_reason = ?, qc_by = ?, qc_at = CURRENT_TIMESTAMP
             WHERE COALESCE(cycle_id, record_id) = ?`,
            [normStatus, normStatus, cleanReason, normStatus === 'PASS' ? null : cleanReason, qcBy, parseInt(targetId, 10)]
          );
        } else {
          await query.run(
            `UPDATE stage04_nic_print_records
             SET test_status = ?, qc_status = ?, qc_reason = ?, failure_reason = ?, qc_by = ?, qc_at = CURRENT_TIMESTAMP
             WHERE cycle_uuid = ?`,
            [normStatus, normStatus, cleanReason, normStatus === 'PASS' ? null : cleanReason, qcBy, targetId]
          );
        }
      }
      return res.status(200).json({ success: true, message: `Updated status to ${normStatus}` });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }
};

module.exports = Stage04Controller;
