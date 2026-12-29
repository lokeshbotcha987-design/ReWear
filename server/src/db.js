import pg from 'pg';
import { getConfig } from './config.js';

const { Pool } = pg;

let pool = null;
let customAdapter = null;

/**
 * Allows tests to inject a real PostgreSQL engine adapter (e.g., PGlite)
 * exposing { query(text, params), transaction(fn) }.
 */
export function setDbAdapter(adapter) {
  customAdapter = adapter;
}

export function getPool() {
  if (!pool) {
    const cfg = getConfig();
    if (!cfg.databaseUrl) {
      throw new Error('DATABASE_URL is not configured. See server/.env.example.');
    }
    pool = new Pool({
      connectionString: cfg.databaseUrl,
      ssl: cfg.dbSsl ? { rejectUnauthorized: false } : undefined,
      max: 10,
      idleTimeoutMillis: 30000,
    });
  }
  return pool;
}

export async function query(text, params = []) {
  if (customAdapter) {
    return customAdapter.query(text, params);
  }
  return getPool().query(text, params);
}

export async function withTransaction(fn) {
  if (customAdapter) {
    return customAdapter.transaction(fn);
  }
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
