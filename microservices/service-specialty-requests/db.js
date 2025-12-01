// Service Specialty Requests - MySQL Database Connection
const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'university',
  waitForConnections: true,
  connectionLimit: 50,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0,
  connectTimeout: 10000,
  idleTimeout: 600000
});

async function testConnection() {
  try {
    const connection = await pool.getConnection();
    console.log('✅ Service Specialty Requests connected to MySQL database');
    connection.release();
    return true;
  } catch (error) {
    console.error('❌ Service Specialty Requests MySQL connection error:', error.message);
    return false;
  }
}

async function query(sql, params = []) {
  try {
    const [rows] = await pool.execute(sql, params);
    return rows;
  } catch (error) {
    if (['PROTOCOL_CONNECTION_LOST', 'ECONNRESET', 'ETIMEDOUT'].includes(error.code)) {
      console.error('Database connection error, attempting recovery:', error.message);
    }
    console.error('Query error:', error.message, 'SQL:', sql.substring(0, 120));
    throw error;
  }
}

async function withTransaction(handler) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await handler(connection);
    await connection.commit();
    return result;
  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      console.error('Transaction rollback failed:', rollbackError.message);
    }
    throw error;
  } finally {
    connection.release();
  }
}

function getPoolStats() {
  return {
    totalConnections: pool.pool?._allConnections?.length || 0,
    freeConnections: pool.pool?._freeConnections?.length || 0,
    queueLength: pool.pool?._connectionQueue?.length || 0,
    config: {
      connectionLimit: pool.pool?.config?.connectionLimit || 50
    }
  };
}

async function healthCheck() {
  try {
    const connection = await pool.getConnection();
    await connection.ping();
    connection.release();
    return { healthy: true, stats: getPoolStats() };
  } catch (error) {
    return { healthy: false, error: error.message, stats: getPoolStats() };
  }
}

module.exports = {
  pool,
  query,
  withTransaction,
  testConnection,
  getPoolStats,
  healthCheck
};
