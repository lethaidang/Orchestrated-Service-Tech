// Kiểm tra an toàn dùng chung (lấy từ nhánh main, commit "modernize stack", chỉ giữ phần đang dùng).
import { createHash, timingSafeEqual } from 'node:crypto';
import dns from 'node:dns/promises';
import { lookup as dnsLookup } from 'node:dns';
import https from 'node:https';
import net from 'node:net';

// Giới hạn số lần trong một khoảng thời gian cho mỗi khoá (mã khách, IP). Trả false khi vượt mức.
// Bộ nhớ có trần (maxKeys): quá nhiều IP/ID cùng lúc thì bỏ khoá hết hạn trước, vẫn quá thì bỏ khoá cũ nhất.
export function rateLimiter(max: number, windowMs: number, maxKeys = 10_000) {
  const hits = new Map<string, { n: number; until: number }>();
  return (key: string, now = Date.now()) => {
    if (hits.size >= maxKeys) {
      for (const [k, v] of hits) if (v.until <= now) hits.delete(k);
      for (const k of hits.keys()) {
        if (hits.size < maxKeys) break;
        hits.delete(k); // Map giữ thứ tự thêm vào: khoá đầu là khoá cũ nhất
      }
    }
    const h = hits.get(key);
    if (!h || h.until <= now) {
      hits.set(key, { n: 1, until: now + windowMs });
      return true;
    }
    return ++h.n <= max;
  };
}

// So sánh token/khoá trong thời gian cố định: băm SHA-256 hai bên rồi so, nên không lộ cả độ dài lẫn phần khớp.
export function safeEqual(a: unknown, b: unknown): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const x = createHash('sha256').update(a, 'utf8').digest(),
    y = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(x, y) && a === b;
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

// Dải IP không được tải file tới (chống SSRF): nội bộ, loopback, link-local, CGNAT, tài liệu, multicast, dành riêng…
// IPv6 chặn thêm các dạng nhúng IPv4 (::ffff:, NAT64 64:ff9b::, 6to4 2002::, Teredo 2001::) vì có thể trỏ về IP nội bộ.
// Hai danh sách riêng: BlockList của Node đối chiếu IPv4 với cả quy tắc IPv6 dạng nhúng (::ffff:0:0/96)
// nên gộp chung thì mọi IPv4 đều bị chặn nhầm.
const BLOCKED4 = new net.BlockList(),
  BLOCKED6 = new net.BlockList();
for (const [net4, bits] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 3], // multicast 224/4 + dành riêng 240/4 + broadcast
] as const)
  BLOCKED4.addSubnet(net4, bits, 'ipv4');
for (const [net6, bits] of [
  ['::', 96], // :: , ::1 và dạng tương thích IPv4 cũ ::a.b.c.d
  ['::ffff:0:0', 96], // IPv4-mapped
  ['64:ff9b::', 96], // NAT64
  ['64:ff9b:1::', 48],
  ['100::', 64], // discard
  ['2001::', 32], // Teredo
  ['2001:db8::', 32], // tài liệu
  ['2002::', 16], // 6to4
  ['fc00::', 7], // unique local
  ['fe80::', 10], // link-local
  ['fec0::', 10], // site-local (cũ)
  ['ff00::', 8], // multicast
] as const)
  BLOCKED6.addSubnet(net6, bits, 'ipv6');
export function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, '').replace(/%.*$/, ''),
    version = net.isIP(clean);
  if (version === 4) return BLOCKED4.check(clean, 'ipv4');
  if (version === 6) return BLOCKED6.check(clean, 'ipv6');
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

// Tải file https công khai mà không bị DNS rebinding: kiểm tra IP ngay lúc kết nối (lookup của chính kết nối đó),
// nên tên miền không thể đổi sang IP nội bộ sau bước kiểm tra. Không theo chuyển hướng, có giới hạn dung lượng và thời gian.
export async function safeFetchBytes(
  rawUrl: string,
  opts: { maxBytes?: number; timeoutMs?: number } = {},
): Promise<{ data: Buffer; mime: string }> {
  const url = await assertSafeExternalUrl(rawUrl),
    maxBytes = opts.maxBytes ?? 25 * 1024 * 1024;
  const lookup: net.LookupFunction = (host, options, cb) =>
    dnsLookup(host, { ...options, all: false }, (err, address, family) => {
      if (err) return cb(err, '', 0);
      if (isPrivateOrReservedIp(String(address)))
        return cb(new Error('Attachment URL resolved to a non-public IP address'), '', 0);
      cb(null, address as string, family);
    });
  return new Promise((resolve, reject) => {
    const req = https.get(url, { lookup, timeout: opts.timeoutMs ?? 30_000 }, (res) => {
      if ((res.statusCode || 0) < 200 || (res.statusCode || 0) >= 300) {
        res.resume();
        return reject(new Error('HTTP ' + res.statusCode)); // gồm cả 3xx: không theo chuyển hướng
      }
      const parts: Buffer[] = [];
      let size = 0;
      res.on('data', (c: Buffer) => {
        size += c.length;
        if (size > maxBytes) req.destroy(new Error('File too large'));
        else parts.push(c);
      });
      res.on('end', () =>
        resolve({
          data: Buffer.concat(parts),
          mime: String(res.headers['content-type'] || '').split(';')[0],
        }),
      );
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('Timeout')));
    req.on('error', reject);
  });
}
