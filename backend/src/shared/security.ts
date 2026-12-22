// Kiểm tra an toàn dùng chung (lấy từ nhánh main, commit "modernize stack", chỉ giữ phần đang dùng).
import { timingSafeEqual } from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';

// Giới hạn số lần trong một khoảng thời gian cho mỗi khoá (mã khách, IP). Trả false khi vượt mức.
export function rateLimiter(max: number, windowMs: number) {
  const hits = new Map<string, { n: number; until: number }>();
  return (key: string, now = Date.now()) => {
    if (hits.size > 5000) for (const [k, v] of hits) if (v.until <= now) hits.delete(k);
    const h = hits.get(key);
    if (!h || h.until <= now) {
      hits.set(key, { n: 1, until: now + windowMs });
      return true;
    }
    return ++h.n <= max;
  };
}

// So sánh token/khoá không lộ độ dài khớp qua thời gian phản hồi.
export function safeEqual(a: unknown, b: unknown): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const x = Buffer.from(a, 'utf8'),
    y = Buffer.from(b, 'utf8');
  return x.length === y.length && timingSafeEqual(x, y);
}

// YYYY-MM-DD và là ngày có thật (chặn 2026-02-31).
export function isIsoDate(value: unknown): value is string {
  const m = typeof value === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  if (!m) return false;
  const y = +m[1],
    mo = +m[2],
    d = +m[3],
    dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/i, ''),
    version = net.isIP(clean);
  if (version === 4) {
    const [a, b] = clean.split('.').map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    );
  }
  if (version === 6) {
    const low = clean.toLowerCase();
    return (
      low === '::' || low === '::1' || /^f[cd]/.test(low) || /^fe[89ab]/.test(low) || low.startsWith('ff')
    );
  }
  return true;
}

// Chỉ tải file từ URL https công khai: chặn localhost, mạng nội bộ, IP dành riêng (chống SSRF).
export async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  const url = new URL(rawUrl);
  if (url.protocol !== 'https:') throw new Error('Only HTTPS attachment URLs are allowed');
  if (url.username || url.password) throw new Error('URLs with embedded credentials are not allowed');
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || /\.(localhost|local|internal)$/.test(host))
    throw new Error('Local or internal hostnames are not allowed');
  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) throw new Error('Private or reserved IP addresses are not allowed');
    return url;
  }
  const records = await dns.lookup(host, { all: true });
  if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address)))
    throw new Error('Attachment URL resolved to a non-public IP address');
  return url;
}
