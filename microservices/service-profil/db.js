// Service Profil - MySQL Database Connection
const mysql = require('mysql2/promise');
require('dotenv').config();

// Create connection pool with improved settings
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'university',
  waitForConnections: true,
  connectionLimit: 50, // Increased from 10 to handle more concurrent requests
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0,
  connectTimeout: 10000, // 10 seconds timeout for establishing connection
  idleTimeout: 600000 // 10 minutes idle timeout
});

// Test connection
async function testConnection() {
  try {
    const connection = await pool.getConnection();
    console.log('✅ Service Profil connected to MySQL database');
    connection.release();
    return true;
  } catch (error) {
    console.error('❌ Service Profil MySQL connection error:', error.message);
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

async function ensureSchema() {
  const connection = await pool.getConnection();
  try {
    await connection.query(`
      CREATE TABLE IF NOT EXISTS teacher_profiles (
        id CHAR(36) NOT NULL,
        user_id CHAR(36) NOT NULL UNIQUE,
        phone VARCHAR(30) NULL,
        office_location VARCHAR(120) NULL,
        office_hours VARCHAR(255) NULL,
        bio TEXT NULL,
        expertise TEXT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        INDEX idx_teacher_profiles_user (user_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
  } finally {
    connection.release();
  }
}

ensureSchema().catch((error) => {
  console.error('Failed to ensure teacher_profiles schema:', error.message);
});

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
  withTransaction,
  testConnection,
  getPoolStats,
  healthCheck
};
