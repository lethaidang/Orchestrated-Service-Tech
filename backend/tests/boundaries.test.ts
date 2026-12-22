// Ranh giới micro-service: mỗi service chỉ đọc ghi schema của mình (svc_<tên>), gọi service khác qua index.ts của nó.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const files = (dir: string): string[] =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((d) =>
      d.isDirectory()
        ? files(path.join(dir, d.name))
        : d.name.endsWith('.ts')
          ? [path.join(dir, d.name).replace(/\\/g, '/')]
          : [],
    );
const all = files('backend/src');
const svcOf = (f: string) => (f.match(/^backend\/src\/svc\/([^/]+)\//) || [])[1];
const tablesIn = (s: string) =>
  [...s.matchAll(/\b(svc_[a-z]+|public)\.([a-z_]+)\b/g)]
    .map((m) => m[0])
    .filter((t) => t !== 'public.hostia_migrations');

describe('ranh giới micro-service', () => {
  it('service chỉ đọc ghi bảng trong schema của mình', () => {
    const bad: string[] = [];
    for (const f of all.filter(svcOf))
      for (const t of tablesIn(fs.readFileSync(f, 'utf8')))
        if (!t.startsWith('svc_' + svcOf(f) + '.')) bad.push(`${f} → ${t}`);
    expect(bad).toEqual([]);
  });
  it('gateway, server, shared không đụng database; legacy chỉ dùng schema public', () => {
    const bad: string[] = [];
    for (const f of all.filter(
      (f) => !svcOf(f) && !f.startsWith('backend/src/legacy/') && f !== 'backend/src/db.ts',
    ))
      for (const t of tablesIn(fs.readFileSync(f, 'utf8'))) bad.push(`${f} → ${t}`);
    for (const f of all.filter((f) => f.startsWith('backend/src/legacy/')))
      for (const t of tablesIn(fs.readFileSync(f, 'utf8')))
        if (!t.startsWith('public.')) bad.push(`${f} → ${t}`);
    expect(bad).toEqual([]);
  });
  it('gọi service khác chỉ qua cổng index.ts của service đó', () => {
    const bad: string[] = [];
    for (const f of all) {
      const me = svcOf(f);
      for (const m of fs.readFileSync(f, 'utf8').matchAll(/(?:from|import\()\s*'([^']+)'/g)) {
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1]));
        const other = svcOf(target + '/');
        if (other && other !== me && !target.endsWith(`svc/${other}/index.js`)) bad.push(`${f} → ${m[1]}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it('mỗi service có schema riêng trong migration', () => {
    const sql = fs.readFileSync('backend/supabase/migrations/0036_service_schemas.sql', 'utf8');
    for (const s of fs.readdirSync('backend/src/svc'))
      if (!['payment', 'shipping'].includes(s))
        expect(sql).toContain('create schema if not exists svc_' + s + ';');
  });
});
