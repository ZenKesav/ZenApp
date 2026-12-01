const db = require('../connection');
const logger = require('../../../config/logger.config');

async function up() {
  await db.initDatabase();
  logger.info('[MIGRATION 007] Adding print and QR validation columns to stage04_nic_print_records...');

  const sql = `
    ALTER TABLE stage04_nic_print_records ADD COLUMN IF NOT EXISTS is_printed BOOLEAN DEFAULT FALSE;
    ALTER TABLE stage04_nic_print_records ADD COLUMN IF NOT EXISTS printed_at TIMESTAMPTZ;
    ALTER TABLE stage04_nic_print_records ADD COLUMN IF NOT EXISTS is_qr_validated BOOLEAN DEFAULT FALSE;
    ALTER TABLE stage04_nic_print_records ADD COLUMN IF NOT EXISTS qr_validation_status VARCHAR(20);
    ALTER TABLE stage04_nic_print_records ADD COLUMN IF NOT EXISTS qr_validated_at TIMESTAMPTZ;
    CREATE INDEX IF NOT EXISTS idx_s04_printed ON stage04_nic_print_records(is_printed);
    CREATE INDEX IF NOT EXISTS idx_s04_qr_valid ON stage04_nic_print_records(is_qr_validated);
  `;

  await db.query.exec(sql);
  logger.info('[MIGRATION 007] stage04_nic_print_records columns updated successfully.');
}

if (require.main === module) {
  up().then(() => {
    console.log('Migration 007 completed.');
    process.exit(0);
  }).catch(err => {
    console.error('Migration 007 failed:', err);
    process.exit(1);
  });
}

module.exports = { up };
