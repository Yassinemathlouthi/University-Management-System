// Service Attendance - MySQL Database Connection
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
    console.log('✅ Service Attendance connected to MySQL database');
    connection.release();
    return true;
  } catch (error) {
    console.error('❌ Service Attendance MySQL connection error:', error.message);
    return false;
  }
}

async function query(sql, params = []) {
  try {
    const [rows] = await pool.execute(sql, params);
    return rows;
  } catch (error) {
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

async function ensureSchema() {
  const connection = await pool.getConnection();
  try {
    await connection.query(`
      CREATE TABLE IF NOT EXISTS teacher_absences (
        id CHAR(36) PRIMARY KEY,
        teacher_id CHAR(36) NOT NULL,
        department_id CHAR(36) NULL,
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        start_time TIME NULL,
        end_time TIME NULL,
        reason VARCHAR(500) NOT NULL,
        details TEXT NULL,
        coverage_plan TEXT NULL,
        attachment_url VARCHAR(1024) NULL,
        status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
        submitted_at DATETIME NOT NULL,
        reviewed_at DATETIME NULL,
        reviewed_by CHAR(36) NULL,
        review_comments TEXT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_teacher_absences_teacher (teacher_id),
        INDEX idx_teacher_absences_status (status),
        INDEX idx_teacher_absences_department (department_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
  } finally {
    connection.release();
  }
}

ensureSchema().catch((error) => {
  console.error('Failed to ensure teacher_absences schema:', error.message);
});

module.exports = {
  pool,
  query,
  withTransaction,
  testConnection,
  getPoolStats,
  healthCheck
};

