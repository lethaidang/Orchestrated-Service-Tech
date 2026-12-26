// One-time bootstrap for the platform owner. Does not expose a public super-admin registration endpoint.
// Dùng 2 cách: chạy tay (npm run admin:create) hoặc web tự gọi lúc khởi động khi Render có đủ
// PLATFORM_ADMIN_USERNAME / PLATFORM_ADMIN_EMAIL / PLATFORM_ADMIN_PASSWORD (gói Free không có Shell).
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { initDb, closeDb, query, transaction } from '../db.js';
import { hashPassword, verifyPassword } from '../svc/auth/index.js';
import { runWithTenantContext } from '../shared/request-context.js';

export const platformAdminConfigured = () =>
  !!(
    process.env.PLATFORM_ADMIN_USERNAME &&
    process.env.PLATFORM_ADMIN_EMAIL &&
    process.env.PLATFORM_ADMIN_PASSWORD
  );

// Tạo / cập nhật quản trị nền tảng; đồng thời là owner của doanh nghiệp mặc định (quán Yours Hearth) để vào hộp thư.
// Gọi lại nhiều lần an toàn: mật khẩu đổi theo biến môi trường; mật khẩu không đổi thì không đăng xuất ai.
export async function provisionPlatformAdmin(source: 'cli' | 'startup' = 'cli') {
  const username = String(process.env.PLATFORM_ADMIN_USERNAME || '')
    .trim()
    .toLowerCase();
  const email = String(process.env.PLATFORM_ADMIN_EMAIL || '')
    .trim()
    .toLowerCase();
  const password = String(process.env.PLATFORM_ADMIN_PASSWORD || '');
  const displayName = String(process.env.PLATFORM_ADMIN_NAME || 'ChatOS Platform Admin')
    .trim()
    .slice(0, 120);
  if (!/^[a-z0-9][a-z0-9._-]{2,79}$/.test(username))
    throw new Error(
      'PLATFORM_ADMIN_USERNAME must be 3–80 chars: lowercase letters, numbers, dot, underscore or dash.',
    );
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    throw new Error('PLATFORM_ADMIN_EMAIL is invalid.');
  if (password.length < 14 || password.length > 1024)
    throw new Error('PLATFORM_ADMIN_PASSWORD must contain at least 14 characters.');
  if (!process.env.DATABASE_URL && process.env.NODE_ENV === 'production')
    throw new Error('Set DATABASE_URL before bootstrapping the production platform admin.');

  await initDb();
  const existing = (
    await query<any>(
      'select id,email,username,password_hash from svc_auth.staff_users where lower(email)=lower($1) or lower(username)=lower($2) limit 1',
      [email, username],
    )
  ).rows[0];
  // khởi động lại web mà mật khẩu vẫn vậy → giữ nguyên hash và phiên đăng nhập
  const samePassword = !!existing && (await verifyPassword(password, existing.password_hash));
  const passwordHash = samePassword ? existing.password_hash : await hashPassword(password);
  if (existing && (existing.email.toLowerCase() !== email || existing.username.toLowerCase() !== username))
    throw new Error('The supplied email or username already belongs to a different account.');
  await transaction(async (run) => {
    let userId = existing?.id;
    if (userId) {
      await run(
        'update svc_auth.staff_users set password_hash=$2,display_name=$3,is_demo=false where id=$1',
        [userId, passwordHash, displayName],
      );
      if (!samePassword) await run('delete from svc_auth.staff_sessions where user_id=$1', [userId]);
    } else {
      const created = await run<any>(
        'insert into svc_auth.staff_users(email,username,password_hash,display_name) values($1,$2,$3,$4) returning id',
        [email, username, passwordHash, displayName],
      );
      userId = created.rows[0].id;
    }
    await run(
      'insert into svc_platform.platform_admins(user_id) values($1) on conflict (user_id) do nothing',
      [userId],
    );
    await run(
      `insert into svc_platform.audit_logs(actor_user_id,action,resource_type,resource_id,metadata)
       values($1::uuid,'platform.admin.bootstrapped','user',$1::text,$2::jsonb)`,
      [userId, JSON.stringify({ username, source })],
    );
    // owner của doanh nghiệp mặc định (cùng cách chọn như migration 0041)
    const org = (
      await run<any>(
        `select op.organization_id from svc_tenant.organization_properties op
           join svc_shop.properties p on p.id=op.property_id
          order by (p.slug='hostia-demo-homestay') desc, p.created_at asc limit 1`,
      )
    ).rows[0];
    if (org)
      await run(
        `insert into svc_tenant.memberships(organization_id,user_id,role,status) values($1,$2,'owner','active')
         on conflict (organization_id,user_id) do update set role='owner',status='active'`,
        [org.organization_id, userId],
      );
  });
  console.info(`Platform administrator provisioned: ${username} (${email}).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    process.loadEnvFile();
  } catch {
    /* CLI env can be supplied by the shell or secret manager */
  }
  runWithTenantContext({ source: 'system' }, () => provisionPlatformAdmin('cli'))
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await closeDb().catch(() => {});
    });
}
