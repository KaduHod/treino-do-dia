import mysql from 'mysql2/promise';

import { config } from '../config.js';

/**
 * Opções de conexão compartilhadas pelo pool da aplicação.
 *
 * - `timezone: 'Z'` + `dateStrings: true`: DATETIME/DATE chegam como string e
 *   são lidos/gravados como UTC, independente do TZ do host ou do container;
 * - `charset: 'utf8mb4'`: acentuação e emojis em nomes/observações.
 *
 * Exportado para teste de regressão: o app inteiro (serviços, runner de
 * migrations e importador) usa este pool, então o fuso efetivo é o do banco
 * (`@@session.time_zone`) e não o fuso local do processo.
 */
export const CONNECTION_OPTIONS = Object.freeze({
  charset: 'utf8mb4',
  timezone: 'Z',
  dateStrings: true,
});

/**
 * Pool único de conexões com o MySQL.
 */
let pool = null;

export function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: config.database.host,
      port: config.database.port,
      user: config.database.user,
      password: config.database.password,
      database: config.database.name,
      waitForConnections: true,
      connectionLimit: config.database.connectionLimit,
      queueLimit: 0,
      ...CONNECTION_OPTIONS,
    });
  }

  return pool;
}

/**
 * Executa `task(connection)` dentro de uma transação, com commit/rollback e
 * devolução da conexão ao pool em qualquer caso.
 */
export async function withTransaction(task) {
  const connection = await getPool().getConnection();

  try {
    await connection.beginTransaction();
    const result = await task(connection);
    await connection.commit();
    return result;
  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      console.error('[db] falha no rollback:', rollbackError.message);
    }
    throw error;
  } finally {
    connection.release();
  }
}

export async function pingDatabase() {
  const [rows] = await getPool().query('SELECT 1 AS ok');
  return Array.isArray(rows) && rows[0]?.ok === 1;
}

export async function closePool() {
  if (!pool) return;
  await pool.end();
  pool = null;
}
