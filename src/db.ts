import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';

const root = process.cwd();
let local: PGlite | undefined;
let pool: pg.Pool | undefined;

async function setupSchemaAndSeed(hasExternalPool: boolean) {
  await query(`create schema if not exists auth; create table if not exists auth.users(id uuid primary key); create or replace function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;`);
  if (!hasExternalPool) await query(`do $$ begin create role authenticated; exception when duplicate_object then null; end $$;`);
  await query('create table if not exists public.hostia_migrations(name text primary key, applied_at timestamptz not null default now())');

  const migrationsDir = path.join(root, 'supabase', 'migrations');
  let files: string[] = [];
  try {
    files = (await fs.readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
  } catch {
    files = [];
  }
  for (const name of files) {
    const exists = await query('select 1 from public.hostia_migrations where name=$1', [name]);
    if (!exists.rows.length) {
      const sql = (await fs.readFile(path.join(migrationsDir, name), 'utf8')).trim();
      if (sql) await query(sql);
      await query('insert into public.hostia_migrations(name) values($1)', [name]);
    }
  }

  const seeded = await query("select 1 from public.hostia_migrations where name='seed.sql'");
  if (!seeded.rows.length) {
    const seedPath = path.join(root, 'supabase', 'seed.sql');
    const seedSql = (await fs.readFile(seedPath, 'utf8')).trim();
    if (seedSql) await query(seedSql);
    await query("insert into public.hostia_migrations(name) values('seed.sql')");
  }
  await query('select 1 from public.properties limit 1');
}

export async function initDb(options: { memory?: boolean } = {}) {
  if (process.env.DATABASE_URL && !options.memory) {
    try {
      const candidate = new pg.Pool({ connectionString: process.env.DATABASE_URL });
      await candidate.query('select 1');
      pool = candidate;
    } catch (err) {
      console.warn('[AI Studio] External DATABASE_URL unavailable, falling back to local PGlite:', (err as Error).message);
    }
  }
  if (pool) {
    await setupSchemaAndSeed(true);
    return;
  }

  if (options.memory) {
    local = new PGlite({ extensions: { btree_gist, pgcrypto } });
    await local.waitReady;
    await setupSchemaAndSeed(false);
    return;
  }

  const dataDir = path.join(root, '.data', 'pglite');
  const pgVersionPath = path.join(dataDir, 'PG_VERSION');
  let canResume = false;
  try {
    await fs.access(path.join(dataDir, 'global'));
    const ver = (await fs.readFile(pgVersionPath, 'utf8')).trim();
    canResume = ver === '19';
  } catch {
    canResume = false;
  }

  if (!canResume) {
    await fs.rm(dataDir, { recursive: true, force: true }).catch(() => {});
    await fs.mkdir(dataDir, { recursive: true });
  } else {
    // Container/archive snapshots may strip empty directories required by Postgres on startup
    const requiredDirs = [
      'pg_commit_ts',
      'pg_dynshmem',
      'pg_notify',
      'pg_replslot',
      'pg_serial',
      'pg_snapshots',
      'pg_stat',
      'pg_stat_tmp',
      'pg_tblspc',
      'pg_twophase',
      'pg_logical/mappings',
      'pg_logical/snapshots',
      'pg_wal/archive_status',
      'pg_wal/summaries',
    ];
    await Promise.all(requiredDirs.map((d) => fs.mkdir(path.join(dataDir, d), { recursive: true })));
  }

  try {
    local = new PGlite(dataDir, { extensions: { btree_gist, pgcrypto } });
    await local.waitReady;
    await setupSchemaAndSeed(false);
  } catch (err) {
    console.warn('[AI Studio] Existing PGlite directory failed to start, reinitializing:', (err as Error).message);
    await local?.close().catch(() => {});
    local = undefined;
    await fs.rm(dataDir, { recursive: true, force: true }).catch(() => {});
    await fs.mkdir(dataDir, { recursive: true });
    local = new PGlite(dataDir, { extensions: { btree_gist, pgcrypto } });
    await local.waitReady;
    await setupSchemaAndSeed(false);
  }
}

export async function query<T extends pg.QueryResultRow = any>(sql: string, params: any[] = []): Promise<{ rows: T[]; rowCount: number }> {
  if (local) {
    if (!params.length && (sql.match(/;/g)?.length || 0) > 1) {
      const results = await local.exec(sql);
      const r = results.at(-1);
      return { rows: (r?.rows ?? []) as T[], rowCount: r?.affectedRows ?? 0 };
    }
    const r = await local.query<T>(sql, params);
    return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
  }
  if (pool) {
    const r = await pool.query<T>(sql, params);
    return { rows: r.rows, rowCount: r.rowCount ?? 0 };
  }
  throw new Error('Database not initialized');
}

export async function closeDb() {
  await local?.close();
  await pool?.end();
}

export async function transaction<T>(fn: (run: <R extends pg.QueryResultRow = any>(sql: string, params?: any[]) => Promise<{ rows: R[]; rowCount: number }>) => Promise<T>): Promise<T> {
  if (local) {
    return local.transaction(async (tx) =>
      fn(async <T2 extends pg.QueryResultRow = any>(sql: string, params: any[] = []): Promise<any> => {
        const r = await tx.query<T2>(sql, params);
        return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
      })
    );
  }
  if (pool) {
    const client = await pool.connect();
    try {
      await client.query('begin');
      const result = await fn(async <T2 extends pg.QueryResultRow = any>(sql: string, params: any[] = []) => (await client.query<T2>(sql, params)) as any);
      await client.query('commit');
      return result;
    } catch (error) {
      await client.query('rollback');
      throw error;
    } finally {
      client.release();
    }
  }
  throw new Error('Database not initialized');
}
