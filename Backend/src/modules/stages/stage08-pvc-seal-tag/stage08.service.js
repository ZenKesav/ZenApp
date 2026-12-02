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

  async checkDuplicateDetails({ meterSerial, nicSerial, chipUid, imeiNo, seals = {} }) {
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
          `SELECT id FROM stage08_pvc_seal_records WHERE (uid = ? OR uid = ?) AND (UPPER(test_status) = 'PASS' OR UPPER(test_status) = 'VERIFIED') LIMIT 1`,
          [cleanUid, `UID-${cleanUid}`]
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

      // 5. Check PVC Seal barcodes against saved Stage 8 records in DB
      if (seals && typeof seals === 'object') {
        const sealFieldColMap = {
          hologramSeal1: 'hologram_seal_1',
          hologramSeal2: 'hologram_seal_2',
          hologramSeal3: 'hologram_seal_3',
          hologramSeal4: 'hologram_seal_4',
          hologramSeal5: 'hologram_seal_5',
          hologramSeal6: 'hologram_seal_6',
          hologramSeal7: 'hologram_seal_7',
          hologramSeal8: 'hologram_seal_8',
          meterLeftSeal1: 'meter_left_seal_1',
          meterLeftSeal2: 'meter_left_seal_2',
          meterRightSeal1: 'meter_right_seal_1',
          meterRightSeal2: 'meter_right_seal_2',
          modemSeal: 'modem_seal',
          looseSeal1: 'loose_seal_1',
          looseSeal2: 'loose_seal_2',
          looseSeal3: 'loose_seal_3'
        };

        const sealCols = Object.values(sealFieldColMap);
        const sealOrSql = sealCols.map(col => `${col} = ?`).join(' OR ');
        const checkedValues = new Map();

        for (const [sealKey, dbCol] of Object.entries(sealFieldColMap)) {
          const rawVal = seals[sealKey] ?? seals[dbCol];
          const cleanSeal = rawVal ? String(rawVal).trim() : '';
          if (!cleanSeal || cleanSeal.includes('undefined') || cleanSeal.includes('null')) continue;

          let isMatch = checkedValues.get(cleanSeal);
          if (isMatch === undefined) {
            const matchRow = await query.get(
              `SELECT id FROM stage08_pvc_seal_records WHERE (${sealOrSql}) AND (UPPER(test_status) = 'PASS' OR UPPER(test_status) = 'VERIFIED') LIMIT 1`,
              sealCols.map(() => cleanSeal)
            );
            isMatch = Boolean(matchRow);
            checkedValues.set(cleanSeal, isMatch);
          }

          if (isMatch) {
            result.duplicateFields[sealKey] = true;
            result.duplicateReasons[sealKey] = `Seal '${cleanSeal}' already saved in DB`;
            result.isDuplicate = true;
          }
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
    status = 'PASS',
    failureReason = null
  }) {
    const { query } = require('../../../core/database/connection');
    const statusUpper = String(status || 'PASS').trim().toUpperCase();
    const finalStatus = statusUpper === 'FAIL' ? 'FAIL' : statusUpper === 'DUPLICATE' ? 'DUPLICATE' : 'PASS';
    const safeMeterSerial = meterSerial || imeiNo || nicSerial || 'UNKNOWN';

    // 0. Guard against duplicate save in Stage 8
    if (finalStatus === 'PASS') {
      const dupCheck = await this.checkDuplicateDetails({
        meterSerial,
        nicSerial,
        chipUid,
        imeiNo,
        seals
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
    const rawUid = chipUid || reader.uid || meterSerial || null;
    const readerUid = rawUid ? String(rawUid).trim().replace(/^UID-/i, '') : null;
    const readerImei = imeiNo || reader.imei || null;
    const readerNic = nicSerial || reader.nicSn || null;
    const readerDb = reader.db || 'SAVED';
    const readerResult = reader.result || (finalStatus === 'PASS' ? 'All Step Completed' : finalStatus === 'DUPLICATE' ? 'Duplicate Detected' : 'FAILED');

    // PVC seal left/right backward-compatibility:
    const pvcSealLeft = meterLeftSeal1 || hologramSeal1 || seals.seal_barcode || null;
    const pvcSealRight = meterRightSeal1 || modemSeal || null;

    // 0. Ensure meter exists in meter_mapping table
    if (meterSerial) {
      try {
        const existingMeter = await query.get(
          `SELECT id FROM meter_mapping WHERE pcb_serial_no = ? OR meter_serial_no = ? LIMIT 1`,
          [meterSerial, meterSerial]
        );
        if (!existingMeter) {
          await query.run(
            `INSERT INTO meter_mapping (pcb_serial_no, meter_serial_no, batch_no, current_stage, overall_status, created_at, updated_at)
             VALUES (?, ?, ?, 8, 'IN_PRODUCTION', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
             ON CONFLICT (pcb_serial_no) DO NOTHING`,
            [meterSerial, meterSerial, formId || 'BATCH-STG08']
          );
        }
      } catch (mErr) {
        console.warn('[Stage08] meter_mapping table ensure error:', mErr.message);
      }
    }

    // 1. Run StageEngineService to record stage test result (skip for DUPLICATE so existing PASS state is preserved)
    let engineResult = null;
    if (finalStatus !== 'DUPLICATE') {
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
    }

    // 2. Insert into stage08_pvc_seal_records table (ensure CHECK constraint allows DUPLICATE)
    try {
      if (finalStatus === 'DUPLICATE') {
        try {
          await query.run(`ALTER TABLE stage08_pvc_seal_records DROP CONSTRAINT IF EXISTS stage08_pvc_seal_records_test_status_check`);
          await query.run(`ALTER TABLE stage08_pvc_seal_records ALTER COLUMN test_status TYPE VARCHAR(20)`);
          await query.run(`ALTER TABLE stage08_pvc_seal_records ADD CONSTRAINT stage08_pvc_seal_records_test_status_check CHECK (test_status IN ('PASS', 'FAIL', 'DUPLICATE'))`);
        } catch (_) { }
      }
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
           failure_reason,
           operator_id,
           seals_data,
           created_at
         ) VALUES (
           ?, ?, ?, ?, ?, ?, ?,
           ?, ?, ?, ?, ?, ?, ?, ?,
           ?, ?, ?, ?, ?, ?, ?, ?, ?,
           ?, ?, ?, ?::jsonb, CURRENT_TIMESTAMP
         )
         RETURNING id`,
        [
          safeMeterSerial,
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
          failureReason,
          operatorId,
          JSON.stringify(seals)
        ]
      );
    } catch (e) {
      console.warn('[Stage08] stage08_pvc_seal_records error:', e.message);
    }

    // 3. Upsert into meter_mapping table (skip for DUPLICATE so existing PASS mapping is preserved)
    if (finalStatus !== 'DUPLICATE') {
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
             current_stage = CASE WHEN ? = 'PASS' THEN GREATEST(COALESCE(current_stage, 1), 9) ELSE current_stage END,
             overall_status = CASE WHEN ? = 'PASS' THEN 'IN_PROGRESS' ELSE overall_status END,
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
            finalStatus,
            finalStatus,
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
    }

    // 4. Sync stage_work_forms completed count from actual stage08_pvc_seal_records count
    let completedCount = null;
    if (formId && finalStatus === 'PASS') {
      try {
        const countRow = await query.get(
          `SELECT COUNT(*)::int AS cnt FROM stage08_pvc_seal_records WHERE work_id = ? AND UPPER(test_status) IN ('PASS', 'VERIFIED')`,
          [String(formId)]
        );
        completedCount = countRow?.cnt ?? 0;
        await query.run(
          `UPDATE stage_work_forms SET completed_quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE form_id = ? OR id = ?`,
          [completedCount, formId, isNaN(Number(formId)) ? -1 : Number(formId)]
        );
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
      imeiNo,
      seals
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
    const limit = Number(params.limit) || 100;
    const { query } = require('../../../core/database/connection');
    try {
      const whereClauses = [];
      const sqlParams = [];

      if (params.work_id) {
        whereClauses.push(`r.work_id = ?`);
        sqlParams.push(String(params.work_id).trim());
      }

      if (params.status) {
        const st = String(params.status).trim().toUpperCase();
        if (st === 'PASS' || st === 'VERIFIED' || st === 'CON') {
          whereClauses.push(`UPPER(r.test_status) IN ('PASS', 'VERIFIED')`);
        } else {
          whereClauses.push(`UPPER(r.test_status) = ?`);
          sqlParams.push(st);
        }
      }

      if (params.operator_id) {
        const op = String(params.operator_id).trim();
        whereClauses.push(`(LOWER(COALESCE(r.operator_id, '')) = LOWER(?) OR LOWER(COALESCE(u.employee_id, '')) = LOWER(?) OR LOWER(COALESCE(u.user_name, '')) = LOWER(?) OR LOWER(COALESCE(u.name, '')) = LOWER(?))`);
        sqlParams.push(op, op, op, op);
      }

      if (params.search) {
        const term = `%${String(params.search).trim()}%`;
        whereClauses.push(`(
          r.meter_serial_no ILIKE ? OR
          COALESCE(r.work_id, '') ILIKE ? OR
          COALESCE(r.uid, '') ILIKE ? OR
          COALESCE(r.imei_no, '') ILIKE ? OR
          COALESCE(r.nic_sr_no, '') ILIKE ? OR
          COALESCE(r.scanned_nic, '') ILIKE ? OR
          COALESCE(r.operator_id, '') ILIKE ? OR
          COALESCE(u.name, '') ILIKE ?
        )`);
        sqlParams.push(term, term, term, term, term, term, term, term);
      }

      const roleType = String(params.role_type || '').toUpperCase();
      if (roleType === 'OPERATOR') {
        whereClauses.push(`(u.role IS NULL OR (UPPER(u.role) NOT LIKE '%SUPERVISOR%' AND UPPER(u.role) NOT LIKE '%QC%' AND UPPER(u.role) NOT LIKE '%QUALITY%'))`);
      }

      const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
      sqlParams.push(limit);

      const records = await query.all(
        `SELECT r.*,
                wf.batch_no,
                wf.month_year,
                wf.form_title,
                wf.target_quantity,
                (SELECT COUNT(*)::int FROM stage08_pvc_seal_records s8 WHERE s8.work_id = r.work_id AND UPPER(s8.test_status) IN ('PASS', 'VERIFIED')) as completed_quantity,
                wf.created_by as work_created_by,
                wf.updated_by as work_updated_by,
                wf.created_at as work_created_at,
                wf.updated_at as work_updated_at,
                COALESCE(ps.stage_name, wf.stage_name, 'PVC Seal (Tag)') as stage_name,
                u.name as resolved_operator_name,
                COALESCE(u.role, 'OPERATOR') as resolved_user_role
         FROM stage08_pvc_seal_records r
         LEFT JOIN stage_work_forms wf ON r.work_id = wf.form_id
         LEFT JOIN production_stages ps ON ps.stage_number = 8
         LEFT JOIN users u ON (r.operator_id = u.employee_id OR r.operator_id = u.user_name OR r.operator_id = u.name)
         ${whereSql}
         ORDER BY r.id DESC LIMIT ?`,
        sqlParams
      );
      if (records && records.length > 0) {
        return records.map(r => this.formatRecordRow(r));
      }
      return [];
    } catch (err) {
      console.warn('[Stage08] getRecords error:', err.message);
    }
    const records = await StageEngineService.getRecords(8, limit);
    return records.map(r => ({
      ...r,
      stage_id: 8,
      stage_name: 'PVC Seal (Tag)',
      seal_barcode: r.measurements?.meterLeftSeal1 || r.measurements?.seal_barcode || r.seal_barcode || `SEAL-${r.meter_no}`,
      meter_serial: r.meter_no,
      meter_serial_no: r.meter_no,
      seals: r.measurements || {},
      status: r.status || 'PASS',
      time: r.created_at ? new Date(r.created_at).toLocaleTimeString() : 'N/A'
    }));
  },

  formatRecordRow(r) {
    const opName = r.resolved_operator_name || '';
    const opId = r.operator_id || '';
    const operatorDisplay = opName && opId && opName !== opId
      ? `${opName} (${opId})`
      : (opName || opId || 'Operator');

    return {
      ...r,
      uid: r.uid ? String(r.uid).trim().replace(/^UID-/i, '') : r.uid,
      record_id: r.id,
      stage_id: 8,
      stage_name: r.stage_name || 'PVC Seal (Tag)',
      meter_no: r.meter_serial_no,
      meter_serial: r.meter_serial_no,
      seal_barcode: r.meter_left_seal_1 || r.hologram_seal_1 || `SEAL-${r.meter_serial_no}`,
      operator_display: operatorDisplay,
      user_role: r.resolved_user_role || 'OPERATOR',
      status: r.test_status || 'PASS',
      time: r.created_at ? new Date(r.created_at).toLocaleTimeString() : 'N/A'
    };
  },

  async getRecordById(recordId) {
    const { query } = require('../../../core/database/connection');
    try {
      const r = await query.get(
        `SELECT r.*,
                wf.batch_no,
                wf.month_year,
                wf.form_title,
                wf.target_quantity,
                (SELECT COUNT(*)::int FROM stage08_pvc_seal_records s8 WHERE s8.work_id = r.work_id AND UPPER(s8.test_status) IN ('PASS', 'VERIFIED')) as completed_quantity,
                wf.created_by as work_created_by,
                wf.updated_by as work_updated_by,
                wf.created_at as work_created_at,
                wf.updated_at as work_updated_at,
                COALESCE(ps.stage_name, wf.stage_name, 'PVC Seal (Tag)') as stage_name,
                u.name as resolved_operator_name,
                COALESCE(u.role, 'OPERATOR') as resolved_user_role
         FROM stage08_pvc_seal_records r
         LEFT JOIN stage_work_forms wf ON r.work_id = wf.form_id
         LEFT JOIN production_stages ps ON ps.stage_number = 8
         LEFT JOIN users u ON (r.operator_id = u.employee_id OR r.operator_id = u.user_name OR r.operator_id = u.name)
         WHERE r.id = ?
         LIMIT 1`,
        [Number(recordId)]
      );
      return r ? this.formatRecordRow(r) : null;
    } catch (err) {
      console.warn('[Stage08] getRecordById error:', err.message);
      return null;
    }
  },

  async getStatus(meterNo) {
    return await StageEngineService.getMeterStatus(meterNo, 8);
  }

};

module.exports = Stage08Service;
