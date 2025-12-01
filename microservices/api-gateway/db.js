// API Gateway - MySQL Database Connection
const mysql = require('mysql2/promise');
require('dotenv').config();

// Create connection pool with improved settings
const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: parseInt(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'university',
  waitForConnections: true,
  connectionLimit: 50, // Increased from 10 to handle more concurrent requests
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0,
  connectTimeout: 60000, // 60 seconds timeout for establishing connection
  acquireTimeout: 60000, // 60 seconds timeout for acquiring connection from pool
  timeout: 60000 // 60 seconds query timeout
});

// Test connection
async function testConnection() {
  try {
    const connection = await pool.getConnection();
    console.log('✅ API Gateway connected to MySQL database');
    connection.release();
    return true;
  } catch (error) {
    console.error('❌ API Gateway MySQL connection error:', error.message);
    return false;
  }
}

// Execute query helper with connection error handling
async function query(sql, params = []) {
  try {
    const [rows] = await pool.execute(sql, params);
    return rows;
  } catch (error) {
    // Check for connection errors
    if (error.code === 'PROTOCOL_CONNECTION_LOST' || error.code === 'ECONNRESET' || error.code === 'ETIMEDOUT') {
      console.error('Database connection error, attempting recovery:', error.message);
      // Connection will be automatically recreated by pool
    }
    console.error('Query error:', error.message, 'SQL:', sql.substring(0, 100));
    throw error;
  }
}

// Get single row
async function queryOne(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

// Get connection pool statistics
function getPoolStats() {
  return {
    totalConnections: pool.pool._allConnections ? pool.pool._allConnections.length : 0,
    freeConnections: pool.pool._freeConnections ? pool.pool._freeConnections.length : 0,
    queueLength: pool.pool._connectionQueue ? pool.pool._connectionQueue.length : 0,
    config: {
      connectionLimit: pool.pool.config ? pool.pool.config.connectionLimit : 50
    }
  };
}

// Health check function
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
  queryOne,
  testConnection,
  getPoolStats,
  healthCheck
};

