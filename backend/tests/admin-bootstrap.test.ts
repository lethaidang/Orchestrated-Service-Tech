// Tài khoản quản trị đầu tiên tạo từ biến môi trường (web tự gọi lúc khởi động trên Render gói Free):
// đăng nhập được, là quản trị nền tảng + owner quán mặc định, vào được hộp thư; khởi động lại không đăng xuất ai.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, initDb, query } from '../src/db.js';
import { buildApp } from '../src/server.js';
import { platformAdminConfigured, provisionPlatformAdmin } from '../src/cli/create-platform-admin.js';
import { runWithTenantContext } from '../src/shared/request-context.js';

let app: any;
const env = ['PLATFORM_ADMIN_USERNAME', 'PLATFORM_ADMIN_EMAIL', 'PLATFORM_ADMIN_PASSWORD'] as const;
const provision = () => runWithTenantContext({ source: 'system' }, () => provisionPlatformAdmin('startup'));
const login = (username: string, password: string) =>
  app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { username, password } });
beforeAll(async () => {
  await initDb({ memory: true });
  app = await buildApp({ initialize: false } as any);
});
afterAll(async () => {
  for (const k of env) delete process.env[k];
  await app?.close();
  await closeDb();
});

describe('tạo tài khoản quản trị từ biến môi trường', () => {
  it('thiếu biến → không làm gì', () => {
    for (const k of env) delete process.env[k];
    expect(platformAdminConfigured()).toBe(false);
  });
  it('lấy lại tài khoản demo cũ (dang): mật khẩu mới, hết bị chặn, quản trị + owner, vào được hộp thư', async () => {
    process.env.PLATFORM_ADMIN_USERNAME = 'dang';
    process.env.PLATFORM_ADMIN_EMAIL = 'dang@yourshearth.com';
    process.env.PLATFORM_ADMIN_PASSWORD = 'mat-khau-moi-rat-dai-123';
    expect(platformAdminConfigured()).toBe(true);
    await provision();
    const u = (await query<any>("select id,is_demo from svc_auth.staff_users where username='dang'")).rows[0];
    expect(u.is_demo).toBe(false);
    const r = await login('dang', 'mat-khau-moi-rat-dai-123');
    expect(r.statusCode, r.body).toBe(200);
    const H = { 'x-staff-token': r.json().token };
    const me = (await app.inject({ url: '/api/v1/auth/me', headers: H })).json();
    expect(me.user.is_platform_admin).toBe(true);
    expect(me.tenant.role).toBe('owner');
    expect((await app.inject({ url: '/api/v1/inbox/conversations', headers: H })).statusCode).toBe(200);
    // khởi động lại web, mật khẩu không đổi → phiên vẫn dùng được
    await provision();
    expect((await app.inject({ url: '/api/v1/auth/me', headers: H })).statusCode).toBe(200);
    // đổi mật khẩu trên Render → phiên cũ hết hạn, mật khẩu cũ không dùng được
    process.env.PLATFORM_ADMIN_PASSWORD = 'mat-khau-doi-lan-hai-456';
    await provision();
    expect((await app.inject({ url: '/api/v1/auth/me', headers: H })).statusCode).toBe(401);
    expect((await login('dang', 'mat-khau-moi-rat-dai-123')).statusCode).toBe(401);
    expect((await login('dang', 'mat-khau-doi-lan-hai-456')).statusCode).toBe(200);
  });
  it('mật khẩu ngắn hơn 14 ký tự → báo lỗi, không tạo', async () => {
    process.env.PLATFORM_ADMIN_USERNAME = 'quantri';
    process.env.PLATFORM_ADMIN_EMAIL = 'quantri@example.com';
    process.env.PLATFORM_ADMIN_PASSWORD = 'ngan';
    await expect(provision()).rejects.toThrow(/14/);
    expect(
      (await query<any>("select 1 from svc_auth.staff_users where username='quantri'")).rows,
    ).toHaveLength(0);
  });
});
