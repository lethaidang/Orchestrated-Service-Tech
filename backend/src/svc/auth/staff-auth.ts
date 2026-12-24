// Đăng nhập nhân viên bằng tên đăng nhập (hoặc email) + mật khẩu. Mật khẩu lưu dạng scrypt; mã phiên trả cho trình duyệt một lần,
// server chỉ giữ sha256 của nó (lộ CSDL cũng không dùng được phiên).
import { randomBytes, scrypt as scryptCb, createHash, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { query } from '../../db.js';
const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number, opt: any) => Promise<Buffer>;
export const SESSION_DAYS = 30;
const sha = (t: string) => createHash('sha256').update(t).digest('hex');

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `scrypt$16384$${salt.toString('base64url')}$${(await scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1 })).toString('base64url')}`;
}
// Giới hạn đầu vào: tên đăng nhập / email ≤ 254 ký tự, mật khẩu ≤ 256 ký tự (chặn gửi chuỗi cực dài làm nặng máy chủ).
export const MAX_USER = 254,
  MAX_PASSWORD = 256;
// Định dạng mật khẩu đã băm: scrypt$N$salt$hash — N là luỹ thừa của 2 (1024…1048576), salt ≥ 16 byte, hash 32–64 byte.
const HASH_FORMAT = /^scrypt\$(\d{4,7})\$([A-Za-z0-9_-]{22,})\$([A-Za-z0-9_-]{43,86})$/;
export function isPasswordHash(stored: unknown) {
  const m = HASH_FORMAT.exec(String(stored || ''));
  if (!m) return false;
  const n = Number(m[1]);
  return n >= 1024 && n <= 1_048_576 && (n & (n - 1)) === 0;
}
export async function verifyPassword(pw: string, stored: string) {
  if (!isPasswordHash(stored) || pw.length > MAX_PASSWORD) return false; // hash hỏng / sai định dạng → không đăng nhập được, không lỗi máy chủ
  const [, n, salt, hash] = stored.split('$');
  const want = Buffer.from(hash, 'base64url');
  try {
    const got = await scrypt(pw, Buffer.from(salt, 'base64url'), want.length, {
      N: Number(n),
      r: 8,
      p: 1,
      maxmem: 256 * Number(n) * 8 + 1024 * 1024,
    });
    return got.length === want.length && timingSafeEqual(got, want);
  } catch {
    return false;
  }
}
// tên đăng nhập (hoặc email) + mật khẩu đúng → mã phiên mới; sai → null (không nói sai tên hay sai mật khẩu)
export async function login(user: string, password: string) {
  const name = String(user || '').trim();
  if (!name || name.length > MAX_USER || String(password || '').length > MAX_PASSWORD) return null;
  const u = (
    await query<any>(
      'select id,email,username,display_name,password_hash from svc_auth.staff_users where lower(username)=lower($1) or lower(email)=lower($1) order by (lower(username)=lower($1)) desc limit 1',
      [name],
    )
  ).rows[0];
  if (!u || !(await verifyPassword(String(password || ''), u.password_hash))) return null;
  const token = randomBytes(32).toString('base64url');
  await query(
    `insert into svc_auth.staff_sessions(token_hash,user_id,expires_at) values($1,$2,now()+interval '${SESSION_DAYS} days')`,
    [sha(token), u.id],
  );
  return {
    token,
    user: { email: u.email, username: u.username, name: u.display_name || u.username || u.email },
  };
}
export async function sessionUser(token: string) {
  if (!token || token.length < 40 || token.length > 200) return null;
  return (
    (
      await query<any>(
        'select u.email,u.username,coalesce(u.display_name,u.username,u.email) as name from svc_auth.staff_sessions s join svc_auth.staff_users u on u.id=s.user_id where s.token_hash=$1 and s.expires_at>now()',
        [sha(token)],
      )
    ).rows[0] || null
  );
}
export async function logout(token: string) {
  if (token) await query('delete from svc_auth.staff_sessions where token_hash=$1', [sha(token)]);
}
