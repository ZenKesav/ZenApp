const { query } = require('../../../core/database/connection');

const MeterModel = {

  async findAll({ search, status, current_stage }) {
    let sql = `SELECT id, pcb_serial_no AS meter_no, COALESCE(meter_serial_no, pcb_serial_no) AS serial_no,
                      batch_no, meter_model AS model, current_stage, overall_status AS status, created_at, updated_at
               FROM meter_mapping`;
    let params = [];
    let conditions = [];

    if (search && search.trim()) {
      const q = `%${search.trim()}%`;
      conditions.push(`(pcb_serial_no ILIKE ? OR meter_serial_no ILIKE ? OR batch_no ILIKE ? OR meter_model ILIKE ?)`);
      params.push(q, q, q, q);
    }

    if (status && status.trim()) {
      conditions.push(`overall_status = ?`);
      params.push(status.trim());
    }

    if (current_stage) {
      conditions.push(`current_stage = ?`);
      params.push(Number(current_stage));
    }

    if (conditions.length > 0) {
      sql += ` WHERE ` + conditions.join(' AND ');
    }

    sql += ` ORDER BY id DESC`;
    return await query.all(sql, params);
  },


  async findByMeterNo(meterNo) {
    return await query.get(
      `SELECT id, pcb_serial_no AS meter_no, COALESCE(meter_serial_no, pcb_serial_no) AS serial_no,
              batch_no, meter_model AS model, current_stage, overall_status AS status, created_at, updated_at
       FROM meter_mapping
       WHERE pcb_serial_no = ? OR meter_serial_no = ?
       LIMIT 1`,
      [meterNo, meterNo]
    );
  },


  async createMeter(meterData) {
    const res = await query.run(
      `INSERT INTO meter_mapping (pcb_serial_no, meter_serial_no, batch_no, meter_model, current_stage, overall_status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        meterData.meter_no,
        meterData.serial_no || meterData.meter_no,
        meterData.batch_no || 'BATCH-2026-01',
        meterData.model || 'SMART-SINGLE-PHASE',
        meterData.current_stage || 1,
        meterData.status || 'IN_PRODUCTION'
      ]
    );
    return res.id;
  },


  async getTraceability(meterNo) {
    const meter = await query.get(
      `SELECT id, pcb_serial_no AS meter_no, COALESCE(meter_serial_no, pcb_serial_no) AS serial_no,
              batch_no, meter_model AS model, current_stage, overall_status AS status, created_at, updated_at
       FROM meter_mapping
       WHERE pcb_serial_no = ? OR meter_serial_no = ?
       LIMIT 1`,
      [meterNo, meterNo]
    );
    if (!meter) return null;

    const testSessions = await query.all(
      `SELECT * FROM test_sessions WHERE meter_no = ? ORDER BY id ASC`,
      [meterNo]
    );

    const stageResults = await query.all(
      `SELECT * FROM stage_results WHERE meter_no = ? ORDER BY stage_id ASC, id ASC`,
      [meterNo]
    );

    const qcInspections = await query.all(
      `SELECT * FROM qc_tests WHERE meter_no = ? OR serial_no = ? ORDER BY id ASC`,
      [meterNo, meterNo]
    );

    return {
      meter,
      testSessions,
      stageResults,
      qcInspections
    };
  }

};

module.exports = MeterModel;
