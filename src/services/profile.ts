import { randomUUID, createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { query } from '../db.js';
import { broadcast } from '../channels/events.js';
import { isIsoDate, isSafeSubpath, isUuid } from '../utils/security.js';

export function normalizePhone(raw: string) {
  let d = raw.replace(/[^\d+]/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = '+' + d.slice(2);
  if (d.startsWith('+')) {
    const rest = d.slice(1).replace(/\D/g, '');
    if (!rest) return '';
    if (rest.startsWith('840') && rest.length >= 11) return '+84' + rest.slice(3);
    return '+' + rest;
  }
  d = d.replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('0')) d = '84' + d.slice(1);
  else if (!d.startsWith('84') && d.length >= 9) d = '84' + d;
  return '+' + d;
}

export function findPhone(text: string) {
  for (const m of String(text || '').matchAll(/\+?\d[\d\s().-]{7,}\d/g)) {
    const raw = m[0].trim();
    if (/\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}/.test(raw)) continue;
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 9 || digits.length > 13) continue;
    if (!(raw.startsWith('+') || digits.startsWith('0') || digits.startsWith('84'))) continue;
    return normalizePhone(raw);
  }
  return null;
}

export function normalizeDiningTime(raw: unknown): string | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  const m = s.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isInteger(h) || !Number.isInteger(min) || h < 0 || h > 23 || min < 0 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

export function nextIsoDay(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function extractCountryCode(text: string, allowBareCountryWord = false): string | null {
  const low = String(text || '').toLowerCase();
  const countries: [RegExp, string][] = [
    [/\b(?:việt nam|viet nam|vietnam|vietnamese|người việt|nguoi viet|vn)\b/i, 'VN'],
    [/\b(?:nhật bản|nhat ban|nhật|japanese|japan)\b/i, 'JP'],
    [/\b(?:hàn quốc|han quoc|hàn|korean|korea)\b/i, 'KR'],
    [/\b(?:nước mỹ|nuoc my|người mỹ|nguoi my|mỹ|usa|u\.s\.a\.|american|united states)\b/i, 'US'],
    [/\b(?:nước pháp|nuoc phap|người pháp|nguoi phap|pháp|france|french)\b/i, 'FR'],
    [/\b(?:nước anh|nuoc anh|vương quốc anh|vuong quoc anh|united kingdom|british|england|uk)\b/i, 'GB'],
    [/\b(?:nước úc|nuoc uc|người úc|nguoi uc|australia|australian)\b/i, 'AU'],
    [/\b(?:trung quốc|trung quoc|china|chinese)\b/i, 'CN'],
    [/\b(?:đài loan|dai loan|taiwan|taiwanese)\b/i, 'TW'],
    [/\b(?:hồng kông|hong kong)\b/i, 'HK'],
    [/\b(?:singapore|singaporean)\b/i, 'SG'],
    [/\b(?:thái lan|thai lan|thailand|thai)\b/i, 'TH'],
  ];
  for (const [r, c] of countries) {
    if (r.test(low)) return c;
  }
  if (allowBareCountryWord) {
    const bare = low
      .normalize('NFC')
      .trim()
      .replace(/[.!?,]+$/g, '')
      .replace(/^(?:(?:mình|tôi|em)\s+)?(?:(?:là|ở|đến từ|mang)\s+)?(?:(?:quốc tịch|người|nước)\s+)?/iu, '')
      .replace(/\s+(?:ạ|nhé|nha)[.!?,]*$/iu, '')
      .replace(/[.!?,]+$/g, '')
      .trim();
    const bareMap: Record<string, string> = {
      'việt nam': 'VN',
      'viet nam': 'VN',
      'người việt': 'VN',
      'anh': 'GB',
      'úc': 'AU',
      'mỹ': 'US',
      'đức': 'DE',
      'pháp': 'FR',
      'hàn': 'KR',
      'nhật': 'JP',
    };
    if (bareMap[bare]) return bareMap[bare];
  }
  return null;
}

export function extractProfile(text: string) {
  const out: any = {};
  const m = text.match(/(?:tên\s+(?:mình|tôi|em)\s+là|mình\s+là|tôi\s+là|em\s+là|my name is|i['’]m)\s+([\p{L}][\p{L}\s.'-]{1,60})/iu);
  if (m) out.full_name = m[1].trim().replace(/[,.!?]+$/, '');
  const phone = findPhone(text);
  if (phone) out.phone = phone;
  return out;
}

export async function getProfile(id: string) {
  const r = await query<any>('select * from public.guest_profiles where conversation_id=$1', [id]);
  return r.rows[0] || null;
}

export async function getCompanions(id: string) {
  const r = await query<any>('select * from public.guest_companions where conversation_id=$1 order by idx asc', [id]);
  return r.rows.map((c: any) => ({
    idx: Number(c.idx),
    id_type: c.id_type || 'cccd',
    id_front: c.id_front_file_id ? { file_id: c.id_front_file_id } : null,
    id_back: c.id_back_file_id ? { file_id: c.id_back_file_id } : null,
  }));
}

export async function ensureProfile(id: string, propertyId: string) {
  await query('insert into public.guest_profiles(conversation_id,property_id) values($1,$2) on conflict do nothing', [id, propertyId]);
  return getProfile(id);
}

export async function mergeProfile(id: string, propertyId: string, fields: any, source: 'ai' | 'staff' = 'ai') {
  await ensureProfile(id, propertyId);
  const old = await getProfile(id);
  const next: any = {};
  const filled = { ...(old?.filled_by || {}) };
  if (fields.adults !== undefined && fields.adults !== null && fields.adults !== '') {
    const a = Number(fields.adults);
    if (!Number.isInteger(a) || a < 1 || a > 30) {
      throw Object.assign(new Error('Số lượng khách phải từ 1 đến 30 người'), { statusCode: 400 });
    }
    fields = { ...fields, adults: a };
  }
  if (fields.country !== undefined && fields.country !== null && fields.country !== '') {
    const code = String(fields.country).trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) {
      throw Object.assign(new Error('Mã quốc gia không hợp lệ'), { statusCode: 400 });
    }
    fields = { ...fields, country: code };
  }
  if (fields.id_type !== undefined && fields.id_type !== null && fields.id_type !== '') {
    const idType = String(fields.id_type).trim().toLowerCase();
    if (idType !== 'cccd' && idType !== 'passport') {
      throw Object.assign(new Error('Loại giấy tờ không hợp lệ'), { statusCode: 400 });
    }
    fields = { ...fields, id_type: idType };
  }
  for (const dk of ['check_in_date', 'check_out_date'] as const) {
    if (fields[dk] !== undefined && fields[dk] !== null && fields[dk] !== '') {
      const ds = String(fields[dk]).slice(0, 10);
      if (!isIsoDate(ds)) {
        throw Object.assign(new Error('Ngày dùng bữa không hợp lệ'), { statusCode: 400 });
      }
      fields = { ...fields, [dk]: ds };
    }
  }
  if (fields.dining_time !== undefined && fields.dining_time !== null && fields.dining_time !== '') {
    const normTime = normalizeDiningTime(fields.dining_time);
    if (!normTime) {
      throw Object.assign(new Error('Khung giờ dùng bữa không hợp lệ (HH:MM)'), { statusCode: 400 });
    }
    fields = { ...fields, dining_time: normTime };
  }
  if (fields.special_requests !== undefined && fields.special_requests !== null) {
    fields = { ...fields, special_requests: String(fields.special_requests).trim().slice(0, 500) };
  }
  if (fields.address !== undefined && fields.address !== null) {
    fields = { ...fields, address: String(fields.address).trim().slice(0, 250) };
  }
  if (fields.room_type_id !== undefined && fields.room_type_id !== null && fields.room_type_id !== '') {
    const rtid = String(fields.room_type_id).trim();
    if (!isUuid(rtid)) {
      throw Object.assign(new Error('Khu vực bàn không hợp lệ'), { statusCode: 400 });
    }
    const ownedRoom = (await query<any>('select id from public.room_types where id=$1 and property_id=$2', [rtid, propertyId])).rows[0];
    if (!ownedRoom) {
      throw Object.assign(new Error('Không tìm thấy khu vực bàn phù hợp'), { statusCode: 400 });
    }
    fields = { ...fields, room_type_id: rtid };
  }
  for (const k of ['full_name', 'phone', 'address', 'country', 'id_type', 'check_in_date', 'check_out_date', 'dining_time', 'special_requests', 'room_type_id', 'adults']) {
    const clearable = k === 'special_requests' || k === 'address' || (source === 'staff' && (k === 'full_name' || k === 'phone'));
    const hasVal = clearable ? fields[k] !== undefined && fields[k] !== null : Boolean(fields[k]);
    if (hasVal && !(source === 'ai' && filled[k] === 'staff')) {
      if (k === 'phone') {
        next[k] = normalizePhone(String(fields[k]).slice(0, 30)) || null;
      } else if (k === 'full_name') {
        next[k] = String(fields[k]).trim().slice(0, 120) || null;
      } else if (k === 'address') {
        next[k] = String(fields[k]).trim().slice(0, 250) || null;
      } else {
        next[k] = fields[k];
      }
      filled[k] = source;
    }
  }
  // For single-day F&B dining bookings, keep check_out_date automatically = check_in_date + 1 day if unset or <= check_in_date
  const ci = isoDate(next.check_in_date ?? old?.check_in_date);
  const co = isoDate(next.check_out_date ?? old?.check_out_date);
  if (ci && (!co || co <= ci)) {
    next.check_out_date = nextIsoDay(ci);
  }
  const cols = Object.keys(next);
  if (cols.length) {
    const sets = cols.map((k, idx) => `${k}=$${idx + 1}`);
    const vals: any[] = cols.map((k) => next[k]);
    sets.push(`filled_by=$${vals.length + 1}::jsonb`, 'updated_at=now()');
    vals.push(JSON.stringify(filled), id);
    await query(`update public.guest_profiles set ${sets.join(',')} where conversation_id=$${vals.length}`, vals);
  }
  const row = await getProfile(id);
  broadcast('profile.updated', profilePayload(row));
  return row;
}

export function missingProfile(p: any) {
  if (!p) return ['full_name', 'phone'];
  return ['full_name', 'phone'].filter((k) => !p[k]);
}

export function profilePayload(p: any, companions?: any[]) {
  const payload: any = {
    conversation_id: p?.conversation_id,
    full_name: p?.full_name ?? null,
    phone: p?.phone ?? null,
    address: p?.address ?? null,
    country: p?.country?.trim?.() ?? p?.country ?? 'VN',
    id_type: p?.id_type ?? null,
    id_front: p?.id_front_file_id ? { file_id: p.id_front_file_id } : null,
    id_back: p?.id_back_file_id ? { file_id: p.id_back_file_id } : null,
    filled_by: p?.filled_by || {},
    missing: missingProfile(p),
    id_consent_at: p?.id_consent_at ?? null,
    updated_at: p?.updated_at ?? null,
    check_in_date: isoDate(p?.check_in_date),
    check_out_date: isoDate(p?.check_out_date),
    dining_time: p?.dining_time ?? null,
    special_requests: p?.special_requests ?? null,
    room_type_id: p?.room_type_id ?? null,
    adults: p?.adults ?? null,
  };
  if (companions) payload.companions = companions;
  return payload;
}

export function isoDate(v: any) {
  if (!v) return null;
  if (typeof v === 'string') return v.slice(0, 10);
  const d = new Date(v);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export async function storeImage({ propertyId, conversationId, kind, mime, data, requireConsent = false, updatePrimary = true }: any) {
  const cleanMime = String(mime).split(';')[0].trim().toLowerCase();
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(cleanMime)) {
    throw Object.assign(new Error('Unsupported image type'), { statusCode: 415 });
  }
  if (!data.length || data.length > 8 * 1024 * 1024) {
    throw Object.assign(new Error('Image must be up to 8 MB'), { statusCode: 413 });
  }
  if (requireConsent) {
    const p = await getProfile(conversationId);
    if (!p?.id_consent_at) throw Object.assign(new Error('Consent required'), { statusCode: 403 });
  }
  const id = randomUUID();
  const dir = path.join(process.cwd(), '.data', 'private', propertyId);
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, id);
  await fs.writeFile(file, data, { flag: 'wx' });
  await query(
    'insert into public.private_files(id,property_id,conversation_id,kind,mime,bytes,storage_path,sha256) values($1,$2,$3,$4,$5,$6,$7,$8)',
    [id, propertyId, conversationId, kind, cleanMime, data.length, file, createHash('sha256').update(data).digest('hex')]
  );
  if (updatePrimary) {
    await ensureProfile(conversationId, propertyId);
    const col = kind === 'id_front' ? 'id_front_file_id' : 'id_back_file_id';
    await query(`update public.guest_profiles set ${col}=$1,updated_at=now() where conversation_id=$2`, [id, conversationId]);
    const fresh = await getProfile(conversationId);
    broadcast('profile.updated', profilePayload(fresh));
  }
  return id;
}

export async function purgePrivateFiles() {
  const privateBase = path.join(process.cwd(), '.data', 'private');
  const due = await query<any>('delete from public.private_files where delete_after<=now() returning id,storage_path');
  for (const f of due.rows) {
    if (f.storage_path && isSafeSubpath(f.storage_path, privateBase)) {
      await fs.rm(f.storage_path, { force: true }).catch(() => {});
    }
    await query('update public.guest_profiles set id_front_file_id=nullif(id_front_file_id,$1),id_back_file_id=nullif(id_back_file_id,$1) where id_front_file_id=$1 or id_back_file_id=$1', [f.id]);
    await query('update public.guest_companions set id_front_file_id=nullif(id_front_file_id,$1),id_back_file_id=nullif(id_back_file_id,$1) where id_front_file_id=$1 or id_back_file_id=$1', [f.id]);
  }
}

export const agreementToken = () => randomBytes(32).toString('base64url');

export function isClearlyEnglish(text: string) {
  if (/[à-ỹđ]/i.test(text)) return false;
  const words =
    String(text || '')
      .toLowerCase()
      .match(
        /\b(?:please|hello|hi|looking|booking|book|table|dinner|lunch|menu|restaurant|seat|seating|vip|party|thanks|thank|could|would|available|reservation|deposit|guest|guests|people|need|want|your|you|with|from|about|have|the|vegetarian|wine|birthday)\b/g
      ) || [];
  return new Set(words).size >= 2;
}

export const detectGuestLanguage = (text: string) => (isClearlyEnglish(text) ? 'en' : 'vi');

export async function guestLanguage(conversationId: string) {
  const rows = await query<any>(
    "select content from public.messages where conversation_id=$1 and role='guest' order by created_at desc,id desc limit 8",
    [conversationId]
  );
  const transcript = rows.rows.map((r: any) => String(r.content || '')).join(' ');
  return isClearlyEnglish(transcript) ? 'en' : 'vi';
}
