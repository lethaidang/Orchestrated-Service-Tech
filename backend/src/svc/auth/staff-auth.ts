// Đăng nhập nhân viên bằng email + mật khẩu. Mật khẩu lưu dạng scrypt; mã phiên trả cho trình duyệt một lần,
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
export async function verifyPassword(pw: string, stored: string) {
  const [kind, n, salt, hash] = String(stored || '').split('$');
  if (kind !== 'scrypt' || !salt || !hash) return false;
  const want = Buffer.from(hash, 'base64url'),
    got = await scrypt(pw, Buffer.from(salt, 'base64url'), want.length, { N: Number(n), r: 8, p: 1 });
  return got.length === want.length && timingSafeEqual(got, want);
}
// email + mật khẩu đúng → mã phiên mới; sai → null (không nói sai email hay sai mật khẩu)
export async function login(email: string, password: string) {
  const u = (
    await query<any>(
      'select id,email,display_name,password_hash from svc_auth.staff_users where lower(email)=lower($1)',
      [String(email || '').trim()],
    )
  ).rows[0];
  if (!u || !(await verifyPassword(String(password || ''), u.password_hash))) return null;
  const token = randomBytes(32).toString('base64url');
  await query(
    `insert into svc_auth.staff_sessions(token_hash,user_id,expires_at) values($1,$2,now()+interval '${SESSION_DAYS} days')`,
    [sha(token), u.id],
  );
  return { token, user: { email: u.email, name: u.display_name || u.email } };
}
export async function sessionUser(token: string) {
  if (!token || token.length < 40) return null;
  return (
    (
      await query<any>(
        'select u.email,coalesce(u.display_name,u.email) as name from svc_auth.staff_sessions s join svc_auth.staff_users u on u.id=s.user_id where s.token_hash=$1 and s.expires_at>now()',
        [sha(token)],
      )
    ).rows[0] || null
  );
}
export async function logout(token: string) {
  if (token) await query('delete from svc_auth.staff_sessions where token_hash=$1', [sha(token)]);
}
