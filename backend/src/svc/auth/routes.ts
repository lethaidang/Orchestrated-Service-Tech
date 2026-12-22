// Auth-service: API đăng nhập / đăng xuất / tài khoản đang đăng nhập.
// Hook onRequest: phiên đăng nhập hợp lệ được dùng như mã nhân viên cho mọi API /api/v1/inbox/*.
import type { FastifyInstance } from 'fastify';
import { rateLimiter } from '../../shared/security.js';
import { login, logout, sessionUser } from './staff-auth.js';

// Mã nội bộ mà các route hộp thư đang kiểm tra (x-staff-token).
export const staffKey = () =>
  process.env.STAFF_TOKEN || (process.env.NODE_ENV === 'production' ? '' : 'demo-staff');

export async function registerAuthRoutes(app: FastifyInstance) {
  // chống dò mật khẩu: 10 lần / 15 phút theo IP, 5 lần / 15 phút theo email
  const perIp = rateLimiter(10, 15 * 60_000),
    perEmail = rateLimiter(5, 15 * 60_000);
  app.post('/api/v1/auth/login', async (req: any, reply) => {
    const email = String(req.body?.email || '')
        .trim()
        .toLowerCase(),
      password = String(req.body?.password || '');
    if (!email || !password) return reply.code(400).send({ error: 'Vui lòng nhập email và mật khẩu.' });
    if (!perIp(req.ip) || !perEmail(email))
      return reply.code(429).send({ error: 'Thử sai quá nhiều lần, vui lòng đợi 15 phút rồi thử lại.' });
    const r = await login(email, password);
    if (!r) return reply.code(401).send({ error: 'Email hoặc mật khẩu không đúng.' });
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
