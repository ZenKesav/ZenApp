const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
require('dotenv').config();

module.exports = {
  host: process.env.DB_HOST || '192.168.20.7',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  user: process.env.DB_USER || 'ZenmeterApplication',
  password: process.env.DB_PASSWORD || '@Kesavk7',
  database: process.env.DB_NAME || 'Zenmeter',
  max: parseInt(process.env.DB_POOL_MAX || '20', 10),
  min: parseInt(process.env.DB_POOL_MIN || '2', 10),
  idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT || '60000', 10),
  connectionTimeoutMillis: parseInt(process.env.DB_CONNECTION_TIMEOUT || '15000', 10),
  keepAlive: true,
  keepAliveInitialDelayMillis: 10000
};
