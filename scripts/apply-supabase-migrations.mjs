import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import pg from 'pg';

dotenv.config({ path: '.env.local', quiet: true });

const caPath = process.argv[2] || process.env.SUPABASE_CA_CERT_PATH;
if (!caPath || !fs.existsSync(caPath)) throw new Error('Pass the Supabase CA certificate path as the first argument');
for (const key of ['SUPABASE_DB_HOST', 'SUPABASE_DB_USER', 'SUPABASE_DB_PASSWORD']) {
  if (!process.env[key]) throw new Error(`Missing ${key}`);
}

const client = new pg.Client({
  host: process.env.SUPABASE_DB_HOST,
  port: Number(process.env.SUPABASE_DB_PORT || 5432),
  database: process.env.SUPABASE_DB_NAME || 'postgres',
  user: process.env.SUPABASE_DB_USER,
  password: process.env.SUPABASE_DB_PASSWORD,
  ssl: { ca: fs.readFileSync(caPath, 'utf8'), rejectUnauthorized: true, servername: process.env.SUPABASE_DB_HOST },
  connectionTimeoutMillis: 10000,
});

const migrationDir = path.resolve('supabase/migrations');
const files = fs.readdirSync(migrationDir).filter((name) => name.endsWith('.sql')).sort();

try {
  await client.connect();
  const identity = await client.query('select current_database() as db, current_user as role');
  if (identity.rows[0].db !== 'postgres' || identity.rows[0].role !== 'postgres') {
    throw new Error('Unexpected database identity; refusing to apply migrations');
  }
  await client.query('create schema if not exists archive_internal');
  await client.query(`create table if not exists archive_internal.migrations (
    filename text primary key,
    sha256 text not null,
    applied_at timestamptz not null default now()
  )`);

  for (const filename of files) {
    const sql = fs.readFileSync(path.join(migrationDir, filename), 'utf8');
    const sha256 = createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex');
    const existing = await client.query('select sha256 from archive_internal.migrations where filename = $1', [filename]);
    if (existing.rows.length) {
      if (existing.rows[0].sha256 !== sha256) throw new Error(`Applied migration was edited: ${filename}`);
      console.log('Already applied:', filename);
      continue;
    }
    await client.query('begin');
    try {
      await client.query("set local statement_timeout = '60s'");
      await client.query(sql);
      await client.query('insert into archive_internal.migrations (filename, sha256) values ($1, $2)', [filename, sha256]);
      await client.query('commit');
      console.log('Applied:', filename);
    } catch (error) {
      await client.query('rollback');
      throw error;
    }
  }
} finally {
  await client.end().catch(() => {});
}
