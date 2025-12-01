require('dotenv').config();
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'university',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

async function query(sql, params) {
  const [results] = await pool.execute(sql, params);
  return results;
}

async function testConnection() {
  try {
    await pool.getConnection();
    console.log('✅ Database connection successful');
    return true;
  } catch (error) {
    console.error('❌ Database connection failed:', error.message);
    return false;
  }
}

async function healthCheck() {
  try {
    await pool.query('SELECT 1');
    return {
      healthy: true,
      stats: {
        total: pool.pool._allConnections.length,
        free: pool.pool._freeConnections.length,
        inUse: pool.pool._allConnections.length - pool.pool._freeConnections.length
      }
    };
  } catch (error) {
    return { healthy: false, error: error.message };
  }
}

module.exports = { query, testConnection, healthCheck, pool };
