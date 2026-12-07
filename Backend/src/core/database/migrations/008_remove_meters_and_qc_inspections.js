const db = require('../connection');
const logger = require('../../../config/logger.config');

async function up() {
  await db.initDatabase();
  const client = await db.pool.connect();
  try {
    logger.info('[MIGRATION 008] Starting removal of redundant meters and qc_inspections tables...');
    await client.query('BEGIN');

    // 1. Safely sync any remaining meters rows into meter_mapping before dropping meters
    const metersExists = await client.query(`SELECT to_regclass('public.meters') AS tbl`);
    if (metersExists.rows[0].tbl) {
      await client.query(`
        INSERT INTO meter_mapping (
          pcb_serial_no,
          meter_serial_no,
          batch_no,
          meter_model,
          current_stage,
          overall_status,
          created_at,
          updated_at
        )
        SELECT
          meter_no,
          serial_no,
          batch_no,
          COALESCE(model, 'ZEN-1P-10-60A'),
          COALESCE(current_stage, 1),
          COALESCE(status, 'IN_PRODUCTION'),
          COALESCE(created_at, CURRENT_TIMESTAMP),
          COALESCE(updated_at, CURRENT_TIMESTAMP)
        FROM meters
        ON CONFLICT (pcb_serial_no) DO UPDATE SET
          meter_serial_no = COALESCE(EXCLUDED.meter_serial_no, meter_mapping.meter_serial_no),
          current_stage = GREATEST(COALESCE(meter_mapping.current_stage, 1), COALESCE(EXCLUDED.current_stage, 1)),
          batch_no = COALESCE(EXCLUDED.batch_no, meter_mapping.batch_no),
          meter_model = COALESCE(EXCLUDED.meter_model, meter_mapping.meter_model),
          updated_at = CURRENT_TIMESTAMP;
      `);
      logger.info('[MIGRATION 008] Synced any remaining meters rows into meter_mapping.');
    }

    // 2. Safely sync any qc_inspections rows that are not in qc_tests (e.g. legacy inspect() rows)
    const qcInspExists = await client.query(`SELECT to_regclass('public.qc_inspections') AS tbl`);
    if (qcInspExists.rows[0].tbl) {
      await client.query(`ALTER TABLE qc_tests ADD COLUMN IF NOT EXISTS serial_no VARCHAR(100) DEFAULT NULL;`);
      await client.query(`ALTER TABLE qc_tests ADD COLUMN IF NOT EXISTS batch_no VARCHAR(100) DEFAULT NULL;`);
      await client.query(`ALTER TABLE qc_tests ADD COLUMN IF NOT EXISTS inspection_data TEXT DEFAULT NULL;`);
      await client.query(`ALTER TABLE qc_tests ADD COLUMN IF NOT EXISTS test_details TEXT DEFAULT NULL;`);

      const qiCountRes = await client.query(`SELECT COUNT(*)::int AS cnt FROM qc_inspections`);
      if (qiCountRes.rows[0].cnt > 0) {
        const qiColsRes = await client.query(
          `SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'qc_inspections'`
        );
        const qiCols = new Set(qiColsRes.rows.map((r) => r.column_name));
        const colOrNull = (col, fallback = 'NULL') => (qiCols.has(col) ? `qi.${col}` : fallback);

        await client.query(`
          INSERT INTO qc_tests (
            qc_id, qc_name, stage_id, stage_name, meter_no, serial_no, batch_no, status, inspection_data, remarks, test_details, created_at
          )
          SELECT
            COALESCE(${colOrNull('qc_id')}, qi.inspector_id, 'QC001'),
            COALESCE(${colOrNull('qc_name')}, qi.inspector_id, 'QC Inspector'),
            COALESCE(${colOrNull('stage_id')}, 0),
            COALESCE(${colOrNull('stage_name')}, 'QC Inspection'),
            qi.meter_no,
            COALESCE(${colOrNull('serial_no')}, qi.meter_no),
            ${colOrNull('batch_no')},
            qi.status,
            qi.inspection_data,
            qi.remarks,
            ${colOrNull('test_details')},
            COALESCE(qi.created_at, CURRENT_TIMESTAMP)
          FROM qc_inspections qi
          WHERE NOT EXISTS (
            SELECT 1 FROM qc_tests qt
            WHERE qt.id = qi.id
               OR (qt.meter_no = qi.meter_no AND qt.created_at = qi.created_at)
          );
        `);
      }
      logger.info('[MIGRATION 008] Verified all qc_inspections records exist in qc_tests.');
    }

    // 3. Drop sync triggers and trigger functions first
    await client.query(`DROP TRIGGER IF EXISTS trg_sync_meters ON meters;`);
    await client.query(`DROP FUNCTION IF EXISTS sync_meters_to_mapping();`);
    await client.query(`DROP TRIGGER IF EXISTS trg_sync_qc_tests ON qc_tests;`);
    await client.query(`DROP FUNCTION IF EXISTS sync_qc_tests_to_inspections();`);
    logger.info('[MIGRATION 008] Dropped sync triggers and functions.');

    // 4. Drop redundant tables
    await client.query(`DROP TABLE IF EXISTS meters CASCADE;`);
    await client.query(`DROP TABLE IF EXISTS qc_inspections CASCADE;`);
    logger.info('[MIGRATION 008] Dropped tables: meters and qc_inspections.');

    await client.query('COMMIT');
    logger.info('[MIGRATION 008] SUCCESS!');
    return true;
  } catch (err) {
    await client.query('ROLLBACK');
    logger.error('[MIGRATION 008] FAILED:', err);
    throw err;
  } finally {
    client.release();
  }
}

if (require.main === module) {
  up()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = { up };
