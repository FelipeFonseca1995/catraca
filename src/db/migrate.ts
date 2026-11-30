import fs from 'node:fs';
import path from 'node:path';
import { pool } from './pool';

export async function runMigrations(): Promise<void> {
  const migrationsDir = path.join(process.cwd(), 'src', 'db', 'migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock(839201)');
    try {
      for (const file of files) {
        const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
        await client.query(sql);
      }
    } finally {
      await client.query('SELECT pg_advisory_unlock(839201)');
    }
  } finally {
    client.release();
  }
}
