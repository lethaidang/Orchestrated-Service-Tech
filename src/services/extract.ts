import { extractProfile, findPhone } from './profile.js';

export type Turn = {
  role: string;
  content: string;
  tool_name?: string;
  tool_payload?: any;
};

export type Room = {
  room_type_id?: string;
  id?: string;
  name: string;
  description?: string;
  max_adults?: number;
  base_price?: number;
  tags?: string[];
  pets_allowed?: boolean;
  total_price?: number;
};

export const fold = (s: any) =>
  String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

export const MARK = {
  offer: /có muốn em đặt trước|có muốn đặt kèm|would you like me to (?:pre-?order|add)/i,
  pickupAsk: /mấy giờ|khung giờ nào|what time/i,
  pickupNoted: /xác nhận món|confirm the pre-?order/i,
  bookingDone: /gửi mã QR đặt cọc|send you the deposit QR|xác nhận giữ bàn/i,
  askName: /họ (?:và )?tên|tên (?:người|anh\/chị|khách)|full name|under what name/i,
  askPhone: /số điện thoại|phone number/i,
  askCountry: /ghi chú|yêu cầu đặc biệt|dị ứng|special requests|dietary/i,
  askDates: /ngày (?:nào|dùng bữa)|khung giờ|which date|what date/i,
};

export const COUNTRY_CODES = (
  'VN US GB FR DE JP KR CN TW HK SG TH MY ID PH KH LA MM AU NZ CA IN RU IT ES NL BE CH AT SE NO DK FI IE PT PL CZ HU GR TR IL AE SA QA EG ZA NG KE MA BR AR CL CO PE MX UA RO BG HR RS SK SI LT LV EE IS LU MT CY BD PK LK NP MN KZ UZ BN TL MO'
).split(' ');

const NON_NAME_REPLY =
  /\b(?:dat ban|ban|khu vuc|phong vip|san vuon|trong nha|quay bar|menu|thuc don|gia|khong|vang|ok|oke|okay|duoc|cam on|thank|xin chao|chao|hello|hi|hoi|cho minh|muon|bao nhieu|sinh nhat|ky niem|an chay|di ung|ghe tre em|ruou vang|steak|hai san|coc|dia chi|gio mo cua|gui xe|dau xe)\b/i;

export function inferDiningTime(text: string): string | undefined {
  const raw = String(text || '');
  const f = fold(raw);

  // Explicit HH:MM or HHhMM or HHgMM or HHh
  const m1 = f.match(/(?<!\d)(\d{1,2})\s*(?::|h|g)\s*(\d{2})?\s*(am|pm|sang|trua|chieu|toi)?\b/);
  if (m1) {
    let h = Number(m1[1]);
    const min = m1[2] ? Number(m1[2]) : 0;
    const suffix = m1[3] || '';
    if (min >= 0 && min <= 59 && h >= 1 && h <= 23) {
      if ((suffix === 'pm' || suffix === 'chieu' || suffix === 'toi') && h < 12) h += 12;
      if (!suffix && h >= 1 && h <= 9 && /toi|chieu|dinner|evening/.test(f)) h += 12;
      if (h >= 9 && h <= 23) {
        return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
      }
    }
  }

  // Vietnamese "6 rưỡi tối", "7 rưỡi"
  const m2 = f.match(/(?<!\d)(\d{1,2})\s*(?:gio\s*)?ruoi\s*(trua|chieu|toi)?/);
  if (m2) {
    let h = Number(m2[1]);
    const suffix = m2[2] || '';
    if (h >= 1 && h <= 22) {
      if ((suffix === 'chieu' || suffix === 'toi' || (!suffix && h <= 9)) && h < 12) h += 12;
      if (h >= 9 && h <= 22) return `${String(h).padStart(2, '0')}:30`;
    }
  }

  return undefined;
}

export function extractSpecialRequests(text: string): string | undefined {
  const f = fold(text);
  const notes: string[] = [];
  if (/sinh nhat|birthday/.test(f)) notes.push('Tiệc sinh nhật');
  if (/ky niem|anniversary|cau hon|hen ho/.test(f)) notes.push('Kỷ niệm / Hẹn hò');
  if (/trang tri|decor|hoa|nen/.test(f)) notes.push('Trang trí bàn');
  if (/an chay|mon chay|vegetarian|vegan/.test(f)) notes.push('Có món chay');
  if (/di ung|allergy|khong an duoc/.test(f)) notes.push('Lưu ý dị ứng thực phẩm');
  if (/ghe tre em|tre em|em be|baby chair|high chair|kids/.test(f)) notes.push('Cần ghế trẻ em');
  if (/cua so|window/.test(f)) notes.push('Ưu tiên gần cửa sổ');
  if (/yen tinh|quiet/.test(f)) notes.push('Góc yên tĩnh');
  if (/banh kem|cake/.test(f)) notes.push('Mang bánh kem');
  if (/ruou vang|wine|corkage/.test(f)) notes.push('Dùng rượu vang');
  if (!notes.length) return undefined;
  return notes.join(', ');
}

function extractBareName(text: string, rooms: Room[]): string | undefined {
  let cleaned = String(text || '').replace(/\+?\d[\d\s().-]{6,}\d/g, ' ').trim();
  cleaned = cleaned
    .replace(/^(?:tên|họ tên|em|mình|tôi|name)\s*(?:là|:)?\s+/iu, '')
    .replace(/^[\s,.!?;:\-]+|[\s,.!?;:\-]+$/g, '')
    .trim();
  if (!cleaned || cleaned.length < 4 || cleaned.length > 60) return undefined;
  if (/[?\d@/\\]/.test(cleaned)) return undefined;
  if (matchRoom(rooms, cleaned)) return undefined;
  if (NON_NAME_REPLY.test(fold(cleaned))) return undefined;
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 5) return undefined;
  if (!words.every((w) => /^[\p{L}'.-]+$/u.test(w))) return undefined;
  return cleaned;
}

export function matchRoom(rooms: Room[], text: string): Room | undefined {
  const q = fold(text);
  if (!q.trim() || !rooms?.length) return undefined;
  for (const r of rooms) {
    const rn = fold(r.name);
    if (rn && q.includes(rn)) return r;
  }
  const tokens = new Set(q.match(/[a-z0-9]+/g) || []);
  const stopWords = new Set(['ban', 'phong', 'khu', 'vuc', 'table', 'room', 'zone', 'chinh', 'nha']);
  let best: { room: Room; score: number } | undefined;
  for (const r of rooms) {
    const words = (fold(r.name).match(/[a-z0-9]{2,}/g) || []).filter((w) => !stopWords.has(w));
    const tags = (r.tags || []).flatMap((t) => fold(t).match(/[a-z0-9]{2,}/g) || []);
    let score = 0;
    for (const w of words) if (tokens.has(w)) score += 2;
    for (const t of tags) if (tokens.has(t)) score += 1;
    // Specific phrase boosts
    if (/trong nha|sanh chinh|may lanh|indoor/.test(q) && /trong nha/.test(fold(r.name))) score += 4;
    if (/san vuon|ngoai troi|garden|outdoor/.test(q) && /san vuon/.test(fold(r.name))) score += 4;
    if (/quay bar|chef|steak|bar/.test(q) && /bar/.test(fold(r.name))) score += 4;
    if (/\bvip\b|rieng tu|private|tiec/.test(q) && /\bvip\b/.test(fold(r.name))) score += 4;
    if (score > (best?.score ?? 0)) best = { room: r, score };
  }
  return best && best.score >= 2 ? best.room : undefined;
}

export function extractFromChat(
  history: Turn[],
  rooms: Room[],
  inferDatesFn?: (text: string) => { check_in: string; check_out: string } | undefined
) {
  const out: any = {};
  const specialSet = new Set<string>();
  let prevOut = '';
  for (const turn of history || []) {
    if (turn.tool_name === 'check_available_rooms' && turn.tool_payload?.arguments) {
      const a = turn.tool_payload.arguments;
      if (a.check_in) out.check_in_date = a.check_in;
      if (a.check_out) out.check_out_date = a.check_out;
      if (a.adults) out.adults = Number(a.adults);
      if (a.dining_time) out.dining_time = a.dining_time;
      continue;
    }
    if (turn.role === 'ai' || turn.role === 'staff') {
      prevOut = String(turn.content || '');
      continue;
    }
    if (turn.role !== 'guest') continue;
    const text = String(turn.content || '');
    const p = extractProfile(text);
    if (p.full_name) out.full_name = p.full_name;
    else if (MARK.askName.test(prevOut)) {
      const bareName = extractBareName(text, rooms);
      if (bareName) out.full_name = bareName;
    }
    if (p.phone) out.phone = p.phone;
    else {
      const ph = findPhone(text);
      if (ph) out.phone = ph;
    }

    const peopleMatch = text.match(/(\d+)\s*(?:người lớn|người|nguoi|khách|khach|ng\b|pax|adults?|guests?|people|persons?)/i);
    if (peopleMatch) {
      const n = Number(peopleMatch[1]);
      if (n >= 1 && n <= 30) out.adults = n;
    }
    if (inferDatesFn) {
      const d = inferDatesFn(text);
      if (d) {
        out.check_in_date = d.check_in;
        out.check_out_date = d.check_out;
      }
    }
    const tm = inferDiningTime(text);
    if (tm) out.dining_time = tm;

    const req = extractSpecialRequests(text);
    if (req) {
      for (const item of req.split(', ')) specialSet.add(item);
    }

    const rm = matchRoom(rooms, text);
    if (rm) out.room_type_id = rm.room_type_id || rm.id;
  }
  if (specialSet.size) out.special_requests = [...specialSet].join(', ');
  return out;
}
