const db = require('../../core/database/connection');
const { query } = db;

const SupervisorService = {

  async getSupervisorTests(filters = {}) {
    const { supervisor_id, stage_id, assigned_stages, status, search, role_type } = filters;
    let client = null;

    if (db.pool) {
      try { client = await db.pool.connect(); } catch (e) { client = null; }
    }

    try {
      if (client) {
        await client.query(`ALTER TABLE supervisor_tests ADD COLUMN IF NOT EXISTS serial_no VARCHAR(100) DEFAULT NULL;`);
        await client.query(`ALTER TABLE supervisor_tests ADD COLUMN IF NOT EXISTS batch_no VARCHAR(100) DEFAULT NULL;`);
        await client.query(`ALTER TABLE supervisor_tests ADD COLUMN IF NOT EXISTS test_data TEXT DEFAULT NULL;`);
        await client.query(`DELETE FROM supervisor_tests WHERE supervisor_name IN ('John Admin', 'Sarah Supervisor') OR meter_no IN ('MTR000001','MTR000002','MTR000003','MTR000004','MTR000005','MTR000006','MTR000007');`);

        let sql = `SELECT st.*, u.role AS supervisor_role FROM supervisor_tests st LEFT JOIN users u ON (LOWER(st.supervisor_id) = LOWER(u.employee_id) OR LOWER(st.supervisor_id) = LOWER(u.user_name) OR LOWER(st.supervisor_id) = LOWER(CAST(u.id AS TEXT))) WHERE 1=1`;
        const params = [];
        let pIdx = 1;

        if (supervisor_id && supervisor_id !== 'ALL') {
          sql += ` AND st.supervisor_id = $${pIdx++}`;
          params.push(String(supervisor_id));
        }

        if (role_type && String(role_type).toUpperCase() === 'SUPERVISOR') {
          sql += ` AND (UPPER(COALESCE(u.role, '')) LIKE '%SUPERVISOR%' OR UPPER(COALESCE(st.supervisor_id, '')) = 'SUPERVISOR')`;
        }
        if (stage_id && stage_id !== 'ALL' && stage_id !== '') {
          sql += ` AND st.stage_id = $${pIdx++}`;
          params.push(parseInt(stage_id, 10));
        } else if (assigned_stages && typeof assigned_stages === 'string' && assigned_stages.trim() !== '') {
          const stageArr = assigned_stages.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n));
          if (stageArr.length > 0) {
            sql += ` AND st.stage_id = ANY($${pIdx++}::int[])`;
            params.push(stageArr);
          }
        }

        if (status && status !== 'ALL' && status !== '') {
          sql += ` AND st.status = $${pIdx++}`;
          params.push(String(status));
        }

        if (search && search.trim() !== '') {
          const s = `%${search.trim().toLowerCase()}%`;
          sql += ` AND (LOWER(st.meter_no) LIKE $${pIdx} OR LOWER(st.serial_no) LIKE $${pIdx} OR LOWER(st.supervisor_name) LIKE $${pIdx} OR LOWER(st.supervisor_id) LIKE $${pIdx})`;
          params.push(s);
          pIdx++;
        }

        sql += ` ORDER BY st.id DESC`;

        const res = await client.query(sql, params);
        return res.rows || [];
      } else {
        let sql = `SELECT st.*, u.role AS supervisor_role FROM supervisor_tests st LEFT JOIN users u ON (LOWER(st.supervisor_id) = LOWER(u.employee_id) OR LOWER(st.supervisor_id) = LOWER(u.user_name) OR LOWER(st.supervisor_id) = LOWER(CAST(u.id AS TEXT))) WHERE 1=1`;
        const params = [];

        if (supervisor_id && supervisor_id !== 'ALL') {
          sql += ` AND st.supervisor_id = ?`;
          params.push(String(supervisor_id));
        }

        if (role_type && String(role_type).toUpperCase() === 'SUPERVISOR') {
          sql += ` AND (UPPER(COALESCE(u.role, '')) LIKE '%SUPERVISOR%' OR UPPER(COALESCE(st.supervisor_id, '')) = 'SUPERVISOR')`;
        }
        if (stage_id && stage_id !== 'ALL' && stage_id !== '') {
          sql += ` AND st.stage_id = ?`;
          params.push(parseInt(stage_id, 10));
        } else if (assigned_stages && typeof assigned_stages === 'string' && assigned_stages.trim() !== '') {
          const stageArr = assigned_stages.split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n));
          if (stageArr.length > 0) {
            const placeholders = stageArr.map(() => '?').join(',');
            sql += ` AND st.stage_id IN (${placeholders})`;
            params.push(...stageArr);
          }
        }

        if (status && status !== 'ALL' && status !== '') {
          sql += ` AND st.status = ?`;
          params.push(String(status));
        }

        if (search && search.trim() !== '') {
          const s = `%${search.trim().toLowerCase()}%`;
          sql += ` AND (LOWER(st.meter_no) LIKE ? OR LOWER(st.serial_no) LIKE ? OR LOWER(st.supervisor_name) LIKE ? OR LOWER(st.supervisor_id) LIKE ?)`;
          params.push(s, s, s, s);
        }

        sql += ` ORDER BY st.id DESC`;

        const res = await query.all(sql, params);
        return res || [];
      }
    } catch (err) {
      console.warn('[SupervisorService] getSupervisorTests warning:', err.message);
      return [];
    } finally {
      if (client) {
        try { client.release(); } catch (e) { }
      }
    }
  },


  async saveSupervisorTest(data = {}) {
    const {
      supervisor_id,
      supervisor_name,
      stage_id,
      stage_name,
      meter_no,
      serial_no,
      batch_no,
      status = 'PASS',
      test_data,
      remarks
    } = data;

    if (!supervisor_id || !stage_id) {
      throw {
        code: 'SUP-TEST-001',
        message: 'Supervisor ID and Stage ID are required.'
      };
    }

    let client = null;
    if (db.pool) {
      try { client = await db.pool.connect(); } catch (e) { client = null; }
    }

    try {
      const testDataStr = typeof test_data === 'object' ? JSON.stringify(test_data) : (test_data || '{}');

      if (client) {
        await client.query(`ALTER TABLE supervisor_tests ADD COLUMN IF NOT EXISTS serial_no VARCHAR(100) DEFAULT NULL;`);
        await client.query(`ALTER TABLE supervisor_tests ADD COLUMN IF NOT EXISTS batch_no VARCHAR(100) DEFAULT NULL;`);
        await client.query(`ALTER TABLE supervisor_tests ADD COLUMN IF NOT EXISTS test_data TEXT DEFAULT NULL;`);
        await client.query(`ALTER TABLE supervisor_tests ADD COLUMN IF NOT EXISTS test_details TEXT DEFAULT NULL;`);
        await client.query(`ALTER TABLE supervisor_tests ADD COLUMN IF NOT EXISTS user_id VARCHAR(50) DEFAULT NULL;`);
        await client.query(`ALTER TABLE supervisor_tests ADD COLUMN IF NOT EXISTS user_name VARCHAR(100) DEFAULT NULL;`);
        try { await client.query(`ALTER TABLE supervisor_tests ALTER COLUMN user_id DROP NOT NULL;`); } catch (e) {}
        try { await client.query(`ALTER TABLE supervisor_tests ALTER COLUMN user_name DROP NOT NULL;`); } catch (e) {}

        const res = await client.query(
          `INSERT INTO supervisor_tests (
             supervisor_id, supervisor_name, user_id, user_name, stage_id, stage_name, meter_no, serial_no, batch_no, status, test_data, test_details, remarks, created_at
           ) VALUES ($1, $2, $1, $2, $3, $4, $5, $6, $7, $8, $9, $9, $10, CURRENT_TIMESTAMP)
           RETURNING *`,
          [
            String(supervisor_id),
            String(supervisor_name || supervisor_id),
            parseInt(stage_id, 10),
            String(stage_name || `Stage ${stage_id}`),
            meter_no ? String(meter_no) : null,
            serial_no ? String(serial_no) : null,
            batch_no ? String(batch_no) : 'BATCH-2026-01',
            String(status),
            testDataStr,
            remarks ? String(remarks) : null
          ]
        );
        return res.rows[0];
      } else {
        const res = await query.run(
          `INSERT INTO supervisor_tests (
             supervisor_id, supervisor_name, stage_id, stage_name, meter_no, serial_no, batch_no, status, test_data, remarks
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            String(supervisor_id),
            String(supervisor_name || supervisor_id),
            parseInt(stage_id, 10),
            String(stage_name || `Stage ${stage_id}`),
            meter_no ? String(meter_no) : null,
            serial_no ? String(serial_no) : null,
            batch_no ? String(batch_no) : 'BATCH-2026-01',
            String(status),
            testDataStr,
            remarks ? String(remarks) : null
          ]
        );
        return { id: res.id, ...data, created_at: new Date().toISOString() };
      }
    } catch (err) {
      console.error('[SupervisorService] saveSupervisorTest error:', err.message);
      throw err;
    } finally {
      if (client) {
        try { client.release(); } catch (e) { }
      }
    }
  },

  async deleteSupervisorTest(id) {
    await query.run(`DELETE FROM supervisor_tests WHERE id = ?`, [id]);
    return true;
  },

  async updateSupervisorTestStatus(id, status, reason) {
    await query.run(`UPDATE supervisor_tests SET status = ?, remarks = ? WHERE id = ?`, [status, reason || null, id]);
    return true;
  }

};

module.exports = SupervisorService;
