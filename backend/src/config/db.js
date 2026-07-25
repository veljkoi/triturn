import mysql from 'mysql2/promise';

export function createPool(config) {
  return mysql.createPool({
    host: config.DB_HOST || '127.0.0.1',
    port: Number(config.DB_PORT || 3306),
    database: config.DB_NAME || 'triturn',
    user: config.DB_USER || 'triturn',
    password: config.DB_PASSWORD || '',
    waitForConnections: true,
    connectionLimit: Number(config.DB_CONNECTION_LIMIT || 10),
    queueLimit: 0
  });
}

export async function checkConnection(pool) {
  const connection = await pool.getConnection();

  try {
    await connection.ping();
  } finally {
    connection.release();
  }
}
