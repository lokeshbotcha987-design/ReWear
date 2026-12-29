import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { closePool, query } from '../db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_DIR = path.resolve(__dirname, '../../../database');

async function migrate() {
  const files = (await fs.readdir(DB_DIR))
    .filter((f) => /^\d+_.+\.sql$/i.test(f))
    .sort();

  for (const file of files) {
    const fullPath = path.join(DB_DIR, file);
    const sql = await fs.readFile(fullPath, 'utf8');
    console.log(`Applying ${file}...`);
    await query(sql);
  }
  console.log(`Applied ${files.length} SQL script(s) successfully.`);
}

migrate()
  .catch((err) => {
    console.error('Migration failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
