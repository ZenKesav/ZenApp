const Stage08Service = require('./stage08.service');

const Stage08Controller = {
  async run(req, res, next) {
    try {
      const { meter_no, operator_id, station_id } = req.body || {};
      const result = await Stage08Service.execute(meter_no, operator_id || req.user?.id, station_id);
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  },

  async submitTest(req, res, next) {
    try {
      const operator = req.body?.operator_id || req.user?.id || req.user?.employee_id || 1;
      const station = req.body?.station_id || 'STATION-08';
      const result = await Stage08Service.submitTest(req.body, operator, station);
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  },

  async validatePair(req, res, next) {
    try {
      const result = await Stage08Service.validatePair(req.body);
      return res.status(200).json({ success: true, ...result });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  },

  async submitSeal(req, res, next) {
    try {
      const operator = req.body?.operator_id || req.user?.id || req.user?.employee_id || 1;
      const station = req.body?.station_id || 'STATION-08';
      const result = await Stage08Service.submitSeal(req.body, operator, station);
      return res.status(200).json({ success: true, ...result });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  },

  async getRecords(req, res, next) {
    try {
      const records = await Stage08Service.getRecords(req.query);
      return res.status(200).json({ success: true, records, data: records });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  },

  async getRecordById(req, res, next) {
    try {
      const { id } = req.params;
      const record = await Stage08Service.getRecordById(id);
      if (!record) {
        return res.status(404).json({ success: false, message: 'Stage 8 record not found.' });
      }
      return res.status(200).json({ success: true, data: record });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  },

  async getStatus(req, res, next) {
    try {
      const { meterNo } = req.params;
      const status = await Stage08Service.getStatus(meterNo);
      return res.status(200).json({ success: true, ...status });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  },

  async readMeter(req, res, next) {
    try {
      const Stage09Service = require('../stage09-meter-box-print/stage09.service');
      const {
        port,
        work_id,
        stage_id,
        operator_id,
        operator_name,
        user_role,
        tunnel_id,
        tunnelId,
        device_id,
        deviceId,
        scanned_nic,
        seals
      } = req.body || {};

      const effectiveOperator = operator_id || req.user?.employee_id || req.user?.name || 'OPERATOR-08';
      const effectiveOperatorName = operator_name || req.user?.name || req.user?.user_name || null;
      const effectiveUserRole = user_role || req.user?.role || null;

      // 1. Read meter via optical DLMS probe
      let readResult = null;
      try {
        readResult = await Stage09Service.readMeterData({
          port,
          work_id,
          stage_id: 8,
          skipDbSave: true,
          operator_id: effectiveOperator,
          operator_name: effectiveOperatorName,
          user_role: effectiveUserRole,
          tunnel_id: tunnel_id || tunnelId,
          device_id: device_id || deviceId
        });
      } catch (readErr) {
        return res.status(200).json({
          success: true,
          matched: false,
          status: 'FAIL',
          db: 'NOT SAVED',
          result: 'FAILED',
          meterData: {
            serialNo: '',
            imeiNo: '',
            nicSrNo: '',
            uid: ''
          },
          message: readErr.message || 'Error communicating with optical probe.'
        });
      }

      const meterData = readResult?.meterData || {};
      const serialNo = meterData.serialNo ? String(meterData.serialNo).trim() : '';
      const imeiNo = meterData.imeiNo ? String(meterData.imeiNo).trim() : '';
      let meterNic = meterData.nicSrNo ? String(meterData.nicSrNo).trim() : '';
      const stripUidPrefix = (v) => (v ? String(v).trim().replace(/^UID-/i, '') : '');
      let uid = stripUidPrefix(readResult?.savedRecord?.uid || meterData.uid) || serialNo || String(Date.now());

      // 2. If meter did not return NIC SN from optical DLMS, check meter_mapping and prior stage records by serial or IMEI
      if (!meterNic && (serialNo || imeiNo)) {
        try {
          const { query } = require('../../../core/database/connection');
          if (serialNo) {
            const mmSerial = await query.get(
              `SELECT nic_serial_no, chip_uid FROM meter_mapping WHERE (meter_serial_no = ? OR pcb_serial_no = ?) AND nic_serial_no IS NOT NULL AND nic_serial_no <> '' LIMIT 1`,
              [serialNo, serialNo]
            );
            if (mmSerial?.nic_serial_no) meterNic = mmSerial.nic_serial_no.trim();
            if (mmSerial?.chip_uid && (!meterData.uid || String(meterData.uid).startsWith('UID-'))) {
              meterData.uid = stripUidPrefix(mmSerial.chip_uid);
              uid = stripUidPrefix(mmSerial.chip_uid) || uid;
            }
          }
          if (!meterNic && imeiNo) {
            const mmImei = await query.get(
              `SELECT nic_serial_no, chip_uid FROM meter_mapping WHERE imei_no = ? AND nic_serial_no IS NOT NULL AND nic_serial_no <> '' LIMIT 1`,
              [imeiNo]
            );
            if (mmImei?.nic_serial_no) meterNic = mmImei.nic_serial_no.trim();
            if (mmImei?.chip_uid && (!meterData.uid || String(meterData.uid).startsWith('UID-'))) {
              meterData.uid = stripUidPrefix(mmImei.chip_uid);
              uid = stripUidPrefix(mmImei.chip_uid) || uid;
            }
          }
          if (!meterNic && imeiNo) {
            const s4 = await query.get(
              `SELECT nic_serial_no FROM stage04_nic_print_records WHERE imei_no = ? AND nic_serial_no IS NOT NULL AND nic_serial_no <> '' ORDER BY id DESC LIMIT 1`,
              [imeiNo]
            );
            if (s4?.nic_serial_no) meterNic = s4.nic_serial_no.trim();
          }
          if (!meterNic && imeiNo) {
            const s2 = await query.get(
              `SELECT nic_serial_no FROM stage02_nic_records WHERE imei_no = ? AND nic_serial_no IS NOT NULL AND nic_serial_no <> '' ORDER BY id DESC LIMIT 1`,
              [imeiNo]
            );
            if (s2?.nic_serial_no) meterNic = s2.nic_serial_no.trim();
          }
          if (meterNic) {
            meterData.nicSrNo = meterNic;
          }
        } catch (_) { }
      }

      // 3. Compare Scanned NIC SN with Meter Read NIC SN
      const effectiveScannedNic = String(
        scanned_nic ||
        seals?.nicSerialNumber ||
        seals?.nic_sn ||
        seals?.nicSerial ||
        seals?.nic_serial_no ||
        ''
      ).trim();
      const effectiveMeterNic = String(meterNic || meterData.nicSrNo || '').trim();

      // Check Duplicate in DB: Before saving or matching, check if any meter or PVC seal details already exist in DB
      const dupCheck = await Stage08Service.checkDuplicateDetails({
        meterSerial: serialNo,
        nicSerial: effectiveScannedNic || effectiveMeterNic,
        chipUid: uid,
        imeiNo,
        seals: seals || {}
      });

      if (dupCheck.isDuplicate) {
        const dupReasonsText = Object.values(dupCheck.duplicateReasons || {}).filter(Boolean).join('; ') || 'Duplicate detected.';
        await Stage08Service.saveStage08Record({
          meterSerial: serialNo || imeiNo || effectiveScannedNic || 'UNKNOWN',
          imeiNo: imeiNo || null,
          nicSerial: effectiveMeterNic || effectiveScannedNic || null,
          chipUid: uid,
          seals: seals || {},
          meterReader: {
            uid,
            status: 'Duplicate',
            meterSn: serialNo || 'NOT DETECTED',
            imei: imeiNo || 'NOT DETECTED',
            nicSn: effectiveMeterNic || effectiveScannedNic || 'NOT DETECTED',
            db: 'SAVED',
            result: 'Duplicate Detected'
          },
          operatorId: effectiveOperator,
          stationId: 'STATION-08',
          formId: work_id,
          status: 'DUPLICATE',
          failureReason: dupReasonsText
        });

        return res.status(200).json({
          success: true,
          matched: false,
          isDuplicate: true,
          status: 'Duplicate',
          db: 'SAVED',
          result: 'Duplicate Detected',
          duplicateFields: dupCheck.duplicateFields,
          duplicateReasons: dupCheck.duplicateReasons,
          meterData: {
            ...meterData,
            serialNo,                                            // Real serial displayed
            imeiNo,                                              // Real IMEI displayed
            nicSrNo: effectiveMeterNic || effectiveScannedNic,   // Real NIC SN displayed
            uid                                                  // Real UID displayed
          },
          savedRecord: { uid, serialNo },
          message: 'Meter details already saved in DB. Duplicate detected and logged.'
        });
      }

      // Check match (NIC must match AND IMEI must be read from meter):
      const isNicMatched = Boolean(
        effectiveScannedNic &&
        effectiveMeterNic &&
        effectiveScannedNic.toLowerCase() === effectiveMeterNic.toLowerCase()
      );
      const hasImei = Boolean(imeiNo);

      // 4. If NIC matched and IMEI read:
      if (isNicMatched && hasImei) {
        const saveRes = await Stage08Service.saveStage08Record({
          meterSerial: serialNo,
          imeiNo,
          nicSerial: effectiveScannedNic,
          chipUid: uid,
          seals: seals || {},
          meterReader: {
            uid,
            status: 'PASS',
            meterSn: serialNo,
            imei: imeiNo,
            nicSn: effectiveMeterNic || effectiveScannedNic,
            db: 'SAVED',
            result: 'All Step Completed'
          },
          operatorId: effectiveOperator,
          stationId: 'STATION-08',
          formId: work_id,
          status: 'PASS'
        });

        if (saveRes && saveRes.isDuplicate) {
          return res.status(200).json({
            success: true,
            matched: false,
            isDuplicate: true,
            status: 'Duplicate',
            db: 'Not Saved',
            result: 'Duplicate Detected',
            duplicateFields: saveRes.duplicateFields || dupCheck.duplicateFields,
            duplicateReasons: saveRes.duplicateReasons || dupCheck.duplicateReasons,
            meterData: {
              ...meterData,
              serialNo,
              imeiNo,
              nicSrNo: effectiveMeterNic || effectiveScannedNic,
              uid
            },
            savedRecord: { uid, serialNo },
            message: 'Meter details already saved in DB. Duplicate detected.'
          });
        }

        return res.status(200).json({
          success: true,
          matched: true,
          status: 'PASS',
          db: 'SAVED',
          result: 'All Step Completed',
          completed_quantity: saveRes.completed_quantity,
          meterData: {
            ...meterData,
            serialNo,
            imeiNo,
            nicSrNo: effectiveMeterNic || effectiveScannedNic,
            uid
          },
          savedRecord: { uid, serialNo },
          message: `NIC SN '${effectiveScannedNic}' matched with Meter. Stage 8 saved and meter_mapping updated.`
        });
      }

      // 5. If IMEI missing, NIC missing, or NIC mismatch -> save FAIL record to DB:
      const failureReason = !hasImei
        ? (!effectiveMeterNic
            ? `Meter IMEI and NIC SN not detected from meter. Scanned NIC is '${effectiveScannedNic}'.`
            : `Meter IMEI not detected from meter.`)
        : !effectiveMeterNic
          ? `NIC SN not detected from meter. Scanned NIC is '${effectiveScannedNic}'.`
          : `NIC SN Mismatch! Scanned NIC '${effectiveScannedNic}' does not match Meter NIC '${effectiveMeterNic}'.`;

      await Stage08Service.saveStage08Record({
        meterSerial: serialNo || imeiNo || effectiveScannedNic || 'UNKNOWN',
        imeiNo: imeiNo || null,
        nicSerial: effectiveMeterNic || null,
        chipUid: uid,
        seals: seals || {},
        meterReader: {
          uid,
          status: 'FAIL',
          meterSn: serialNo || 'NOT DETECTED',
          imei: imeiNo || 'NOT DETECTED',
          nicSn: effectiveMeterNic || 'NOT DETECTED',
          db: 'SAVED',
          result: 'FAILED'
        },
        operatorId: effectiveOperator,
        stationId: 'STATION-08',
        formId: work_id,
        status: 'FAIL',
        failureReason
      });

      return res.status(200).json({
        success: true,
        matched: false,
        status: 'FAIL',
        db: 'SAVED',
        result: 'FAILED',
        meterData: {
          ...meterData,
          serialNo,
          imeiNo,
          nicSrNo: effectiveMeterNic || 'NOT DETECTED',
          uid
        },
        savedRecord: { uid, serialNo },
        message: failureReason
      });
    } catch (err) {
      return res.status(200).json({
        success: true,
        matched: false,
        status: 'FAIL',
        db: 'NOT SAVED',
        result: 'FAILED',
        meterData: {
          serialNo: '',
          imeiNo: '',
          nicSrNo: '',
          uid: ''
        },
        message: err.message || 'Error communicating with optical probe.'
      });
    }
  }
};

module.exports = Stage08Controller;
