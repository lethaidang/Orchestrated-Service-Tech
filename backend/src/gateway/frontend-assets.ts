// Ghép CSS giao diện nhân viên ChatOS từ nhiều file nhỏ thành /chatos.css (giao diện chạy bằng React: /public/app/inbox.js).
// Nguồn: frontend/chatos/css/*.css, ghép theo THỨ TỰ TÊN FILE (01-, 02-, …).
// Bản chạy thử: ghép lại mỗi lần tải trang (sửa file là thấy ngay). Bản chính thức: ghép 1 lần rồi giữ trong bộ nhớ.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const PRODUCTION = process.env.NODE_ENV === 'production' || process.argv.includes('--production');
const cache = new Map<string, string>();

async function sortedFiles(dir: string) {
  return (await readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name));
}
async function readAll(dir: string, ext: string) {
  const parts: string[] = [];
  for (const f of await sortedFiles(dir))
    if (f.isFile() && f.name.endsWith(ext))
      parts.push((await readFile(path.join(dir, f.name), 'utf8')).replace(/\r\n/g, '\n'));
  return parts.join('');
}

export async function buildChatosCss(chatosDir: string) {
  return (
    `/* ChatOS: giao diện nhân viên. File GHÉP TỰ ĐỘNG từ frontend/chatos/css: sửa file nguồn, đừng sửa file này. */\n` +
    (await readAll(path.join(chatosDir, 'css'), '.css'))
  );
}
export async function chatosAsset(chatosDir: string, kind: 'css') {
  if (PRODUCTION && cache.has(kind)) return cache.get(kind)!;
  const out = await buildChatosCss(chatosDir);
  if (PRODUCTION) cache.set(kind, out);
  return out;
}
