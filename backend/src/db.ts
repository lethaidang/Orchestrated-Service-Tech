// Kết nối database: Postgres (Supabase) khi có DATABASE_URL, PGlite khi chạy trên máy.
// Khởi động: chạy lần lượt các migration trong backend/supabase/migrations (danh sách bên dưới), rồi seed.sql một lần.
// Thêm migration mới: tạo file 00NN_ten.sql và thêm tên vào danh sách.
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite/vector';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { rmSync } from 'node:fs';
import pg from 'pg';

const root = process.cwd();
// Khoá DB: mỗi thư mục PGlite chỉ cho MỘT tiến trình mở. Hai server cùng mở một DB (vd. còn sót "npm run dev" cũ)
// là cách nhanh nhất làm hỏng DB — server thứ hai sẽ dừng ngay và báo rõ thay vì âm thầm ghi đè.
async function lockDataDir(dataDir: string) {
  const lock = dataDir.replace(/[\\/]+$/, '') + '.lock';
  // tạo khoá độc quyền ('wx'): hai server khởi động cùng lúc thì chỉ một bên tạo được
  for (let tries = 0; ; tries++) {
    try {
      await fs.writeFile(lock, String(process.pid), { flag: 'wx' });
      break;
    } catch (e: any) {
      if (e.code !== 'EEXIST' || tries > 0) throw e;
      const owner = Number(await fs.readFile(lock, 'utf8').catch(() => '0'));
      let alive = owner === process.pid;
      if (owner && !alive)
        try {
          process.kill(owner, 0);
          alive = true;
        } catch (k: any) {
          alive = k.code === 'EPERM';
        }
      if (owner === process.pid) break;
      if (alive)
        throw Object.assign(
          new Error(
            `DB ${dataDir} đang được tiến trình ${owner} dùng. Tắt server kia trước (Ctrl+C) rồi chạy lại.`,
          ),
          { code: 'DB_LOCKED' },
        );
      await fs.rm(lock, { force: true }); // khoá cũ của tiến trình đã tắt → bỏ rồi tạo lại (độc quyền)
    }
  }
  process.once('exit', () => {
    try {
      rmSync(lock);
    } catch {
      /* đã xoá */
    }
  });
}
let local: PGlite | undefined;
let pool: pg.Pool | undefined;
export function usesPostgres() {
  return !!pool;
}
function openPool(connectionString: string) {
  // Trả số và ngày giống hệt PGlite (pg mặc định trả bigint dạng chữ, ngày theo giờ máy)
  pg.types.setTypeParser(20, Number);
  pg.types.setTypeParser(1082, (v) => new Date(v + 'T00:00:00Z'));
  const url = new URL(connectionString);
  const p = new pg.Pool({ connectionString: stripSslMode(url), max: 5, ssl: sslFor(url) }); // gói Free giới hạn số kết nối nên giữ ít
  p.on('connect', (c) => c.on('error', () => {})); // lỗi của một kết nối rảnh đã được pool báo ở dưới
  p.on('error', (error) => console.error('Mất một kết nối Postgres (sẽ tự nối lại):', error.message)); // không có dòng này thì web sập khi DB ngắt kết nối
  return p;
}
// TLS tới Postgres:
// - DATABASE_CA_CERT (nội dung PEM, vd. chứng chỉ gốc tải ở Supabase → Database Settings → SSL) → mã hoá + kiểm tra chứng chỉ máy chủ.
// - link có sslmode=verify-full / verify-ca → kiểm tra bằng CA hệ thống.
// - chưa có cả hai → vẫn mã hoá nhưng chưa kiểm tra chứng chỉ (Supabase dùng CA riêng); in cảnh báo để bổ sung CA.
// - localhost hoặc sslmode=disable → không TLS.
function sslFor(url: URL): pg.PoolConfig['ssl'] {
  const mode = (url.searchParams.get('sslmode') || '').toLowerCase(),
    ca = (process.env.DATABASE_CA_CERT || '').replace(/\\n/g, '\n').trim();
  if (mode === 'disable' || ['localhost', '127.0.0.1', '::1'].includes(url.hostname)) return undefined;
  if (ca) return { ca, rejectUnauthorized: true };
  if (mode === 'verify-full' || mode === 'verify-ca') return { rejectUnauthorized: true };
  console.warn(
    'Cảnh báo: kết nối Postgres đã mã hoá nhưng CHƯA kiểm tra chứng chỉ máy chủ. Đặt DATABASE_CA_CERT (chứng chỉ gốc Supabase) để bật kiểm tra.',
  );
  return { rejectUnauthorized: false };
}
const stripSslMode = (url: URL) => {
  const u = new URL(url.toString());
  u.searchParams.delete('sslmode'); // pg đọc sslmode trong link sẽ ghi đè cấu hình ssl ở trên
  return u.toString();
};
// Khởi tạo một lần: gọi initDb nhiều lần cùng lúc chỉ chạy một lần. Lỗi thì lần gọi sau thử lại từ đầu.
let ready: Promise<void> | undefined;
export function initDb(options: { memory?: boolean } = {}) {
  ready ??= openAndMigrate(options).catch(async (error) => {
    ready = undefined;
    await closeDb().catch(() => {});
    throw error;
  });
  return ready;
}
async function openAndMigrate(options: { memory?: boolean }) {
  // Bản chạy thật phải có Postgres: không có DATABASE_URL thì dừng ngay, không lặng lẽ dùng DB tạm (mất hết dữ liệu khi khởi động lại).
  if (process.env.NODE_ENV === 'production' && !process.env.DATABASE_URL && !options.memory)
    throw new Error('DATABASE_URL is required in production (chưa đặt link Postgres/Supabase).');
  if (process.env.DATABASE_URL && !options.memory) {
    pool = openPool(process.env.DATABASE_URL);
  } else {
    if (options.memory || process.env.PGLITE_MEMORY === '1')
      local = new PGlite({ extensions: { vector, btree_gist, pgcrypto } });
    else {
      const dataDir = process.env.PGLITE_DATA_DIR || path.join(root, '.data', 'pglite');
      await fs.mkdir(dataDir, { recursive: true });
      await lockDataDir(dataDir);
      local = new PGlite(dataDir, { extensions: { vector, btree_gist, pgcrypto } });
    }
  }
  // Supabase có sẵn auth.* và không cho sửa → chỉ tạo khi chưa có
  if (!(await query("select to_regclass('auth.users') as t")).rows[0].t)
    await query(
      `create schema if not exists auth; create table if not exists auth.users(id uuid primary key); create or replace function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;`,
    );
  if (!(await query("select 1 from pg_roles where rolname='authenticated'")).rows.length)
    await query('create role authenticated');
  await query(
    'create table if not exists public.hostia_migrations(name text primary key, applied_at timestamptz not null default now())',
  );
  if (pool) {
    // nhiều server khởi động cùng lúc (vd. Render chạy bản mới song song bản cũ): chạy migration lần lượt, không đè nhau
    const client = await pool.connect();
    try {
      await client.query("select pg_advisory_lock(hashtext('hostia_migrations'))");
      await runMigrations((sql, params) => client.query(sql, params) as any);
    } finally {
      await client.query("select pg_advisory_unlock(hashtext('hostia_migrations'))").catch(() => {});
      client.release();
    }
  } else await runMigrations(query);
}
async function runMigrations(run: (sql: string, params?: any[]) => Promise<{ rows: any[] }>) {
  for (const name of [
    '0001_init.sql',
    '0002_phase1.sql',
    '0003_inbox.sql',
    '0004_inbox_actions.sql',
    '0005_integration.sql',
    '0006_agreement_audit.sql',
    '0007_deposit_send.sql',
    '0008_conversation_summaries.sql',
    '0009_deposit_send_repair.sql',
    '0010_payment_card_images.sql',
    '0011_media_files.sql',
    '0012_profile_stay_dates.sql',
    '0013_room_guests_companions.sql',
    '0014_review_and_owner_questions.sql',
    '0015_message_translation.sql',
    '0016_quick_replies.sql',
    '0017_voice_transcript.sql',
    '0018_profile_notes.sql',
    '0019_profile_integrated.sql',
    '0020_profile_integrated_backfill.sql',
    '0021_fnb.sql',
    '0022_needs_staff.sql',
    '0023_staff_notes.sql',
    '0024_shop_bank_mb.sql',
    '0025_shop_address_hcm.sql',
    '0026_order_delivery_km.sql',
    '0027_default_ship_fee.sql',
    '0028_rename_chatos.sql',
    '0029_message_actions.sql',
    '0030_files_in_db.sql',
    '0031_total_food_only.sql',
    '0032_ai_resume.sql',
    '0033_ai_shorthand.sql',
    '0034_staff_accounts.sql',
    '0035_shop_name.sql',
    '0036_service_schemas.sql',
    '0037_message_reactions.sql',
    '0038_guest_reactions.sql',
    '0039_staff_username.sql',
  ]) {
    const exists = await run('select 1 from public.hostia_migrations where name=$1', [name]);
    if (!exists.rows.length) {
      await run(await fs.readFile(path.join(root, 'backend', 'supabase', 'migrations', name), 'utf8'));
      await run('insert into public.hostia_migrations(name) values($1)', [name]);
    }
  }
  const seeded = await run("select 1 from public.hostia_migrations where name='seed.sql'");
  if (!seeded.rows.length) {
    await run(await fs.readFile(path.join(root, 'backend', 'supabase', 'seed.sql'), 'utf8'));
    await run("insert into public.hostia_migrations(name) values('seed.sql')");
  }
}
export async function query<T extends pg.QueryResultRow = any>(
  sql: string,
  params: any[] = [],
): Promise<{ rows: T[]; rowCount: number }> {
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
// Đóng kết nối: gọi nhiều lần vẫn an toàn; đóng xong có thể initDb lại.
export async function closeDb() {
  const l = local,
    p = pool;
  local = undefined;
  pool = undefined;
  ready = undefined;
  await Promise.allSettled([l?.close(), p?.end()]);
}
export async function transaction<T>(
  fn: (
    run: <R extends pg.QueryResultRow = any>(
      sql: string,
      params?: any[],
    ) => Promise<{ rows: R[]; rowCount: number }>,
  ) => Promise<T>,
): Promise<T> {
  if (local) {
    return local.transaction(async (tx) =>
      fn(async <T2 extends pg.QueryResultRow = any>(sql: string, params: any[] = []): Promise<any> => {
        const r = await tx.query<T2>(sql, params);
        return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
      }),
    );
  }
  if (pool) {
    const client = await pool.connect();
    let broken: Error | undefined;
    try {
      await client.query('begin');
      const result = await fn(
        async <T2 extends pg.QueryResultRow = any>(sql: string, params: any[] = []) =>
          (await client.query<T2>(sql, params)) as any,
      );
      await client.query('commit');
      return result;
    } catch (error) {
      // rollback lỗi (mất kết nối…) thì vẫn báo lỗi GỐC, và bỏ hẳn kết nối hỏng thay vì trả lại pool
      await client.query('rollback').catch((e: Error) => (broken = e));
      throw error;
    } finally {
      client.release(broken);
    }
  }
  throw new Error('Database not initialized');
}
