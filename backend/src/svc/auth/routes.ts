// Auth-service: API đăng nhập / đăng xuất / tài khoản đang đăng nhập.
// Hook onRequest: phiên đăng nhập hợp lệ được dùng như mã nhân viên cho mọi API /api/v1/inbox/*.
import type { FastifyInstance } from 'fastify';
import { rateLimiter } from '../../shared/security.js';
import { login, logout, sessionUser, MAX_PASSWORD, MAX_USER } from './staff-auth.js';

// Mã nội bộ mà các route hộp thư đang kiểm tra (x-staff-token).
export const staffKey = () =>
  process.env.STAFF_TOKEN || (process.env.NODE_ENV === 'production' ? '' : 'demo-staff');

export async function registerAuthRoutes(app: FastifyInstance) {
  // chống dò mật khẩu: 10 lần / 15 phút theo IP, 5 lần / 15 phút theo tài khoản
  const perIp = rateLimiter(10, 15 * 60_000),
    perUser = rateLimiter(5, 15 * 60_000);
  // body: { user, password } — user là tên đăng nhập hoặc email (vẫn nhận { email } của bản cũ)
  app.post('/api/v1/auth/login', async (req: any, reply) => {
    const raw = req.body?.user ?? req.body?.email,
      password = req.body?.password;
    if (typeof raw !== 'string' || typeof password !== 'string' || !raw.trim() || !password)
      return reply.code(400).send({ error: 'Vui lòng nhập tên đăng nhập và mật khẩu.' });
    const user = raw.trim().toLowerCase();
    if (user.length > MAX_USER || password.length > MAX_PASSWORD)
      return reply.code(400).send({ error: 'Tên đăng nhập hoặc mật khẩu quá dài.' });
    if (!perIp(req.ip) || !perUser(user))
      return reply.code(429).send({ error: 'Thử sai quá nhiều lần, vui lòng đợi 15 phút rồi thử lại.' });
    const r = await login(user, password);
    if (!r) return reply.code(401).send({ error: 'Tên đăng nhập hoặc mật khẩu không đúng.' });
    return r;
  });
  app.get('/api/v1/auth/me', async (req: any, reply) => {
    const u = await sessionUser(String(req.headers['x-staff-token'] || ''));
    return u ? { user: u } : reply.code(401).send({ error: 'Unauthorized' });
  });
  app.post('/api/v1/auth/logout', async (req: any) => {
    await logout(String(req.headers['x-staff-token'] || ''));
    return { ok: true };
  });
  // Phiên đăng nhập hợp lệ → được dùng hộp thư như mã nhân viên (các route cũ không phải sửa)
  app.addHook('onRequest', async (req: any) => {
    if (!req.url.startsWith('/api/v1/inbox/')) return;
    const t = String(req.headers['x-staff-token'] || ''),
      key = staffKey();
    if (!t || !key || t === key) return;
    if (await sessionUser(t)) req.headers['x-staff-token'] = key;
  });
}
