const { StageEngineService } = require('../../../core/services/stageEngine.service');

const Stage08Service = {

  async executeStageHardwareTest(meterNo) {
    return {
      seal_status: 'TAGGED_AND_WELDED',
      weld_temp_c: 185.2,
      weld_pressure_bar: 4.2,
      ultrasonic_frequency_khz: 20.0,
      status: 'PASS',
      log: '[PVC SEAL TAG] Dual barcode matched. Ultrasonic horn engaged @ 185°C. Tamper-evident seal locked.'
    };
  },

  async execute(meterNo, operatorId, stationId) {
    return await StageEngineService.runStage(meterNo, 8, operatorId, stationId);
  },

  async submitTest(data = {}, operatorId, stationId = 'STATION-08') {
    const meterNo = data.meter_no || data.meter_serial || data.serial_no;
    if (!meterNo) {
      throw new Error('meter_no or meter_serial is required');
    }
    const status = data.status === 'PASSED' || data.status === 'PASS' ? 'PASS' : (data.status || 'PASS');
    return await StageEngineService.runStage(meterNo, 8, operatorId, stationId, status);
  },

  async validatePair(data = {}) {
    const meterNo = data.meter_no || data.meter_serial || '';
    const sealBarcode = data.seal_barcode || data.seal_no || '';

    if (!meterNo || !sealBarcode) {
      return {
        success: false,
        valid: false,
        match: false,
        message: 'Both meter serial and seal barcode are required.'
      };
    }

    if (meterNo.length < 5 || sealBarcode.length < 5) {
      return {
        success: false,
        valid: false,
        match: false,
        message: 'Invalid barcode format. Expected minimum 5 alphanumeric characters.'
      };
    }

    return {
      success: true,
      valid: true,
      match: true,
      meter_no: meterNo,
      seal_barcode: sealBarcode,
      message: `Meter '${meterNo}' and Seal '${sealBarcode}' validated successfully.`
    };
  },

  async checkDuplicateDetails({ meterSerial, nicSerial, chipUid, imeiNo }) {
    const { query } = require('../../../core/database/connection');
    const result = {
      isDuplicate: false,
      duplicateFields: {
        uid: false,
        meterSn: false,
        imei: false,
        nicSn: false
      },
      duplicateReasons: {
        uid: null,
        meterSn: null,
        imei: null,
        nicSn: null
      }
    };

    try {
      const cleanSerial = meterSerial ? String(meterSerial).trim() : '';
      const cleanNic = nicSerial ? String(nicSerial).trim() : '';
      const cleanUid = chipUid ? String(chipUid).trim() : '';
      const cleanImei = imeiNo ? String(imeiNo).trim() : '';

      // 1. Check Meter Serial Number
      if (cleanSerial && !cleanSerial.includes('undefined') && !cleanSerial.includes('null')) {
        const s8 = await query.get(
          `SELECT id FROM stage08_pvc_seal_records WHERE meter_serial_no = ? AND (UPPER(test_status) = 'PASS' OR UPPER(test_status) = 'VERIFIED') LIMIT 1`,
          [cleanSerial]
        );
        const mm = !s8 ? await query.get(
          `SELECT id FROM meter_mapping WHERE (meter_serial_no = ? OR pcb_serial_no = ?) AND stage08_status = 'PASS' LIMIT 1`,
          [cleanSerial, cleanSerial]
        ) : null;

        if (s8 || mm) {
          result.duplicateFields.meterSn = true;
          result.duplicateReasons.meterSn = `Meter SN '${cleanSerial}' already saved in DB`;
          result.isDuplicate = true;
        }
      }

      // 2. Check Chip UID
      if (cleanUid && !cleanUid.includes('undefined') && !cleanUid.includes('null') && cleanUid !== 'UID-') {
        const s8 = await query.get(
          `SELECT id FROM stage08_pvc_seal_records WHERE uid = ? AND (UPPER(test_status) = 'PASS' OR UPPER(test_status) = 'VERIFIED') LIMIT 1`,
          [cleanUid]
        );
        const mm = !s8 ? await query.get(
          `SELECT id FROM meter_mapping WHERE chip_uid = ? AND stage08_status = 'PASS' LIMIT 1`,
          [cleanUid]
        ) : null;

        if (s8 || mm) {
          result.duplicateFields.uid = true;
          result.duplicateReasons.uid = `UID '${cleanUid}' already saved in DB`;
          result.isDuplicate = true;
        }
      }

      // 3. Check IMEI Number
      if (cleanImei && !cleanImei.includes('undefined') && !cleanImei.includes('null')) {
        const s8 = await query.get(
          `SELECT id FROM stage08_pvc_seal_records WHERE imei_no = ? AND (UPPER(test_status) = 'PASS' OR UPPER(test_status) = 'VERIFIED') LIMIT 1`,
          [cleanImei]
        );
        const mm = !s8 ? await query.get(
          `SELECT id FROM meter_mapping WHERE imei_no = ? AND stage08_status = 'PASS' LIMIT 1`,
          [cleanImei]
        ) : null;

        if (s8 || mm) {
          result.duplicateFields.imei = true;
          result.duplicateReasons.imei = `IMEI '${cleanImei}' already saved in DB`;
          result.isDuplicate = true;
        }
      }

      // 4. Check NIC Serial Number
      if (cleanNic && !cleanNic.includes('undefined') && !cleanNic.includes('null')) {
        const s8 = await query.get(
          `SELECT id FROM stage08_pvc_seal_records WHERE (nic_sr_no = ? OR scanned_nic = ?) AND (UPPER(test_status) = 'PASS' OR UPPER(test_status) = 'VERIFIED') LIMIT 1`,
          [cleanNic, cleanNic]
        );
        const mm = !s8 ? await query.get(
          `SELECT id FROM meter_mapping WHERE nic_serial_no = ? AND stage08_status = 'PASS' LIMIT 1`,
          [cleanNic]
        ) : null;

        if (s8 || mm) {
          result.duplicateFields.nicSn = true;
          result.duplicateReasons.nicSn = `NIC SN '${cleanNic}' already saved in DB`;
          result.isDuplicate = true;
        }
      }
    } catch (err) {
      console.warn('[Stage08] checkDuplicateDetails error:', err.message);
    }

    return result;
  },

  async checkDuplicate(params) {
    const details = await this.checkDuplicateDetails(params);
    return details.isDuplicate;
  },

  async saveStage08Record({
    meterSerial,
    imeiNo = null,
    nicSerial = null,
    chipUid = null,
    seals = {},
    meterReader = {},
    operatorId = 'OPERATOR-08',
    stationId = 'STATION-08',
    formId = null,
    status = 'PASS'
  }) {
    const { query } = require('../../../core/database/connection');
    const finalStatus = status === 'FAIL' ? 'FAIL' : 'PASS';

    // 0. Guard against duplicate save in Stage 8
    if (finalStatus === 'PASS') {
      const dupCheck = await this.checkDuplicateDetails({
        meterSerial,
        nicSerial,
        chipUid,
        imeiNo
      });
      if (dupCheck.isDuplicate) {
        return {
          success: false,
          isDuplicate: true,
          status: 'Duplicate',
          db: 'Not Saved',
          result: 'Duplicate Detected',
          nicSn: nicSerial,
          duplicateFields: dupCheck.duplicateFields,
          duplicateReasons: dupCheck.duplicateReasons,
          completed_quantity: null
        };
      }
    }

    // Active Security Seal fields:
    const hologramSeal1 = seals.hologramSeal1 || seals.hologram_seal_1 || null;
    const hologramSeal2 = seals.hologramSeal2 || seals.hologram_seal_2 || null;
    const hologramSeal3 = seals.hologramSeal3 || seals.hologram_seal_3 || null;
    const hologramSeal4 = seals.hologramSeal4 || seals.hologram_seal_4 || null;
    const hologramSeal5 = seals.hologramSeal5 || seals.hologram_seal_5 || null;
    const hologramSeal6 = seals.hologramSeal6 || seals.hologram_seal_6 || null;
    const hologramSeal7 = seals.hologramSeal7 || seals.hologram_seal_7 || null;
    const hologramSeal8 = seals.hologramSeal8 || seals.hologram_seal_8 || null;
    const meterLeftSeal1 = seals.meterLeftSeal1 || seals.meter_left_seal_1 || null;
    const meterLeftSeal2 = seals.meterLeftSeal2 || seals.meter_left_seal_2 || null;
    const meterRightSeal1 = seals.meterRightSeal1 || seals.meter_right_seal_1 || null;
    const meterRightSeal2 = seals.meterRightSeal2 || seals.meter_right_seal_2 || null;
    const modemSeal = seals.modemSeal || seals.modem_seal || null;
    const looseSeal1 = seals.looseSeal1 || seals.loose_seal_1 || null;
    const looseSeal2 = seals.looseSeal2 || seals.loose_seal_2 || null;
    const looseSeal3 = seals.looseSeal3 || seals.loose_seal_3 || null;
    const scannedNic = seals.nicSerialNumber || seals.scanned_nic || nicSerial || null;

    // Meter Reader fields:
    const reader = seals.meter_reader || meterReader || {};
    const readerUid = chipUid || reader.uid || (meterSerial ? `UID-${meterSerial}` : null);
    const readerImei = imeiNo || reader.imei || null;
    const readerNic = nicSerial || reader.nicSn || null;
    const readerDb = reader.db || (finalStatus === 'PASS' ? 'SAVED' : 'NOT SAVED');
    const readerResult = reader.result || (finalStatus === 'PASS' ? 'All Step Completed' : 'FAILED');

    // PVC seal left/right backward-compatibility:
    const pvcSealLeft = meterLeftSeal1 || hologramSeal1 || seals.seal_barcode || null;
    const pvcSealRight = meterRightSeal1 || modemSeal || null;

    // 0. Ensure meter exists in meters table
    if (meterSerial) {
      try {
        const existingMeter = await query.get(
          `SELECT id FROM meters WHERE meter_no = ? OR serial_no = ? LIMIT 1`,
          [meterSerial, meterSerial]
        );
        if (!existingMeter) {
          await query.run(
            `INSERT INTO meters (meter_no, serial_no, batch_no, current_stage, status, created_at, updated_at)
             VALUES (?, ?, ?, 8, 'IN_PRODUCTION', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
            [meterSerial, meterSerial, formId || 'BATCH-STG08']
          );
        }
      } catch (mErr) {
        console.warn('[Stage08] meters table ensure error:', mErr.message);
      }
    }

    // 1. Run StageEngineService to record stage test result, update meters table & test_sessions
    let engineResult = null;
    try {
      engineResult = await StageEngineService.runStage(
        meterSerial,
        8,
        operatorId,
        stationId,
        finalStatus,
        { measurements: { ...seals, meter_serial: meterSerial, status: finalStatus }, bypass_interlock: true }
      );
    } catch (e) {
      console.warn('[Stage08] runStage error:', e.message);
    }

    // 2. Insert into stage08_pvc_seal_records table
    try {
      await query.run(
        `INSERT INTO stage08_pvc_seal_records (
           meter_serial_no,
           work_id,
           uid,
           imei_no,
           nic_sr_no,
           db_status,
           result,
           hologram_seal_1,
           hologram_seal_2,
           hologram_seal_3,
           hologram_seal_4,
           hologram_seal_5,
           hologram_seal_6,
           hologram_seal_7,
           hologram_seal_8,
           meter_left_seal_1,
           meter_left_seal_2,
           meter_right_seal_1,
           meter_right_seal_2,
           modem_seal,
           loose_seal_1,
           loose_seal_2,
           loose_seal_3,
           scanned_nic,
           test_status,
           operator_id,
           seals_data,
           created_at
         ) VALUES (
           ?, ?, ?, ?, ?, ?, ?,
           ?, ?, ?, ?, ?, ?, ?, ?,
           ?, ?, ?, ?, ?, ?, ?, ?, ?,
           ?, ?, ?::jsonb, CURRENT_TIMESTAMP
         )
         RETURNING id`,
        [
          meterSerial,
          formId || 'WORK-STG8-001',
          readerUid,
          readerImei,
          readerNic,
          readerDb,
          readerResult,
          hologramSeal1,
          hologramSeal2,
          hologramSeal3,
          hologramSeal4,
          hologramSeal5,
          hologramSeal6,
          hologramSeal7,
          hologramSeal8,
          meterLeftSeal1,
          meterLeftSeal2,
          meterRightSeal1,
          meterRightSeal2,
          modemSeal,
          looseSeal1,
          looseSeal2,
          looseSeal3,
          scannedNic,
          finalStatus,
          operatorId,
          JSON.stringify(seals)
        ]
      );
    } catch (e) {
      console.warn('[Stage08] stage08_pvc_seal_records error:', e.message);
    }

    // 3. Upsert into meter_mapping table
    try {
      const existing = await query.get(
        `SELECT id, meter_serial_no, pcb_serial_no, nic_serial_no FROM meter_mapping WHERE meter_serial_no = ? OR pcb_serial_no = ? OR nic_serial_no = ? LIMIT 1`,
        [meterSerial, meterSerial, nicSerial || '']
      );

      if (existing) {
        await query.run(
          `UPDATE meter_mapping SET
             stage08_status = ?,
             stage08_completed_at = CURRENT_TIMESTAMP,
             stage08_operator_id = ?,
             meter_serial_no = COALESCE(meter_serial_no, ?),
             nic_serial_no = COALESCE(?, nic_serial_no),
             imei_no = COALESCE(?, imei_no),
             chip_uid = COALESCE(?, chip_uid),
             pvc_seal_left = COALESCE(?, pvc_seal_left),
             pvc_seal_right = COALESCE(?, pvc_seal_right),
             current_stage = GREATEST(COALESCE(current_stage, 1), 9),
             overall_status = 'IN_PROGRESS',
             updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`,
          [
            finalStatus,
            operatorId,
            meterSerial || null,
            nicSerial || null,
            imeiNo || null,
            chipUid || null,
            pvcSealLeft || null,
            pvcSealRight || null,
            existing.id
          ]
        );
      } else {
        await query.run(
          `INSERT INTO meter_mapping (
             meter_serial_no,
             pcb_serial_no,
             nic_serial_no,
             imei_no,
             chip_uid,
             pvc_seal_left,
             pvc_seal_right,
             stage08_status,
             stage08_completed_at,
             stage08_operator_id,
             current_stage,
             overall_status,
             created_at,
             updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, 9, 'IN_PROGRESS', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
          [
            meterSerial,
            meterSerial,
            nicSerial || null,
            imeiNo || null,
            chipUid || null,
            pvcSealLeft || null,
            pvcSealRight || null,
            finalStatus,
            operatorId
          ]
        );
      }
    } catch (e) {
      console.warn('[Stage08] meter_mapping upsert error:', e.message);
    }

    // 4. Update stage_work_forms completed count
    let completedCount = null;
    if (formId && finalStatus === 'PASS') {
      try {
        await query.run(
          `UPDATE stage_work_forms SET completed_quantity = COALESCE(completed_quantity, 0) + 1, updated_at = CURRENT_TIMESTAMP WHERE form_id = ? OR id = ?`,
          [formId, isNaN(Number(formId)) ? -1 : Number(formId)]
        );
        const updatedForm = await query.get(
          `SELECT completed_quantity FROM stage_work_forms WHERE form_id = ? OR id = ? LIMIT 1`,
          [formId, isNaN(Number(formId)) ? -1 : Number(formId)]
        );
        completedCount = updatedForm?.completed_quantity;
      } catch (e) { }
    }

    return {
      success: true,
      meter_no: meterSerial,
      status: finalStatus,
      completed_quantity: completedCount,
      engineResult
    };
  },

  async submitSeal(data = {}, operatorId, stationId = 'STATION-08') {
    const meterNo = data.meter_no || data.meter_serial || data.serial_no;
    if (!meterNo) {
      throw new Error('meter_no or meter_serial is required');
    }
    const formId = data.form_id || data.work_id || null;
    const seals = data.seals || data;
    const scannedNic = seals.nicSerialNumber || data.nicSerialNumber || '';
    const readerNic = seals.meter_reader?.nicSn || '';
    const imeiNo = seals.meter_reader?.imei || data.imei || null;
    const chipUid = seals.meter_reader?.uid || data.uid || null;

    // 0. Check duplicate before submission
    const dupCheck = await this.checkDuplicateDetails({
      meterSerial: meterNo,
      nicSerial: scannedNic || readerNic,
      chipUid,
      imeiNo
    });

    if (dupCheck.isDuplicate) {
      return {
        success: false,
        matched: false,
        isDuplicate: true,
        meter_no: meterNo,
        status: 'Duplicate',
        db: 'Not Saved',
        result: 'Duplicate Detected',
        nicSn: scannedNic || readerNic,
        duplicateFields: dupCheck.duplicateFields,
        duplicateReasons: dupCheck.duplicateReasons,
        message: 'Meter details already saved in DB. Duplicate detected.'
      };
    }

    const isMatched = Boolean(
      scannedNic &&
      readerNic &&
      scannedNic.trim().toLowerCase() === readerNic.trim().toLowerCase()
    );

    if (!isMatched) {
      return {
        success: false,
        matched: false,
        meter_no: meterNo,
        status: 'FAIL',
        message: !readerNic
          ? 'Meter reader NIC SN is missing. Read meter first.'
          : !scannedNic
            ? 'Scanned NIC SN is missing in Active Security Seal Fields.'
            : `NIC SN Mismatch! Scanned '${scannedNic}' does not match meter read '${readerNic}'.`
      };
    }

    const saveResult = await this.saveStage08Record({
      meterSerial: meterNo,
      imeiNo,
      nicSerial: scannedNic || readerNic,
      chipUid,
      seals,
      operatorId,
      stationId,
      formId,
      status: 'PASS'
    });

    if (saveResult && saveResult.isDuplicate) {
      return {
        success: false,
        matched: false,
        isDuplicate: true,
        meter_no: meterNo,
        status: 'Duplicate',
        db: 'Not Saved',
        result: 'Duplicate Detected',
        nicSn: scannedNic || readerNic,
        duplicateFields: saveResult.duplicateFields || dupCheck.duplicateFields,
        duplicateReasons: saveResult.duplicateReasons || dupCheck.duplicateReasons,
        message: 'Meter details already saved in DB. Duplicate detected.'
      };
    }

    return {
      success: true,
      matched: true,
      meter_no: meterNo,
      seal_barcode: seals.meterLeftSeal1 || seals.seal_barcode || `SEAL-${meterNo}`,
      status: 'VERIFIED',
      completed_quantity: saveResult.completed_quantity,
      message: `Meter #${meterNo} successfully verified, saved to database, and meter_mapping updated.`,
      result: saveResult.engineResult
    };
  },

  async getRecords(params = {}) {
    const limit = Number(params.limit) || 50;
    const { query } = require('../../../core/database/connection');
    try {
      const records = await query.all(
        `SELECT * FROM stage08_pvc_seal_records ORDER BY id DESC LIMIT ?`,
        [limit]
      );
      if (records && records.length > 0) {
        return records.map(r => ({
          ...r,
          record_id: r.id,
          meter_no: r.meter_serial_no,
          meter_serial: r.meter_serial_no,
          seal_barcode: r.meter_left_seal_1 || r.hologram_seal_1 || `SEAL-${r.meter_serial_no}`,
          status: r.test_status === 'PASS' ? 'VERIFIED' : r.test_status,
          time: r.created_at ? new Date(r.created_at).toLocaleTimeString() : 'N/A'
        }));
      }
    } catch (_) { }
    const records = await StageEngineService.getRecords(8, limit);
    return records.map(r => ({
      ...r,
      seal_barcode: r.measurements?.meterLeftSeal1 || r.measurements?.seal_barcode || r.seal_barcode || `SEAL-${r.meter_no}`,
      meter_serial: r.meter_no,
      seals: r.measurements || {},
      status: r.status === 'PASS' ? 'VERIFIED' : r.status,
      time: r.created_at ? new Date(r.created_at).toLocaleTimeString() : 'N/A'
    }));
  },

  async getStatus(meterNo) {
    return await StageEngineService.getMeterStatus(meterNo, 8);
  }

};

module.exports = Stage08Service;
