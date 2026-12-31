// Đọc cả đoạn chat theo ngữ cảnh để lấy thông tin khách cho bảng "Tích hợp ChatOS":
// họ tên, SĐT, quốc tịch, giấy tờ, ngày nhận/trả phòng, số người, loại phòng.
// Câu trả lời ngắn được hiểu theo câu hỏi ngay trước nó (vd. hỏi họ tên → "Nguyễn Thị Lan").
// Thông tin nói sau ghi đè thông tin nói trước (khách đổi ý / sửa lại).
import { findPhone, PHONE_RUN } from '../customer/index.js';

export const fold = (s: any) =>
  String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

// Khách viết tắt / không dấu / gõ dư chữ ("ko dc j", "bn tiền", "okkk", "mún đặt bàn") → chữ đầy đủ không dấu,
// để bộ trả lời theo luật và các bộ dò (khiếu nại, giảm giá…) hiểu như khách viết đủ. AI thật đọc bảng tương tự trong docs/AI-HOC.md.
const SHORT: Record<string, string> = {
  ko: 'khong',
  k: 'khong',
  kh: 'khong',
  kg: 'khong',
  hok: 'khong',
  hong: 'khong',
  hem: 'khong',
  hk: 'khong',
  khg: 'khong',
  dc: 'duoc',
  dk: 'duoc',
  dx: 'duoc',
  j: 'gi',
  gj: 'gi',
  z: 'vay',
  v: 'vay',
  zay: 'vay',
  dzay: 'vay',
  r: 'roi',
  rui: 'roi',
  mik: 'minh',
  mk: 'minh',
  mjk: 'minh',
  mjnh: 'minh',
  mn: 'moi nguoi',
  ng: 'nguoi',
  cj: 'chi',
  bn: 'ban',
  nhiu: 'nhieu',
  bnhieu: 'bao nhieu',
  bnh: 'bao nhieu',
  bnhiu: 'bao nhieu',
  baonhieu: 'bao nhieu',
  sdt: 'so dien thoai',
  dt: 'dien thoai',
  ntn: 'nhu the nao',
  trc: 'truoc',
  vs: 'voi',
  cx: 'cung',
  cg: 'cung',
  lm: 'lam',
  bt: 'biet',
  mun: 'muon',
  mog: 'mong',
  dag: 'dang',
  dg: 'dang',
  wa: 'qua',
  qa: 'qua',
  thik: 'thich',
  iu: 'yeu',
  ns: 'noi',
  ak: 'a',
  ah: 'a',
  oki: 'ok',
  oke: 'ok',
  okie: 'ok',
  okela: 'ok',
  oce: 'ok',
  okay: 'ok',
  uk: 'u',
  um: 'u',
  tks: 'cam on',
  thks: 'cam on',
  thanks: 'cam on',
  thank: 'cam on',
  camon: 'cam on',
  cmon: 'cam on',
  hnay: 'hom nay',
  hn: 'hom nay',
  hqua: 'hom qua',
  bh: 'bay gio',
  bjo: 'bay gio',
  bgio: 'bay gio',
  tnay: 'toi nay',
  tn: 'toi nay',
  thui: 'thoi',
  thoy: 'thoi',
  nka: 'nha',
  nhak: 'nha',
  lem: 'lam',
  mih: 'minh',
  mag: 'mang',
  kb: 'khong biet',
  kbt: 'khong biet',
  bik: 'biet',
  bjk: 'biet',
  hum: 'hom',
  dzui: 'vui',
  zui: 'vui',
  sip: 'ship',
  sjp: 'ship',
  cf: 'ca phe',
  cafe: 'ca phe',
  caphe: 'ca phe',
  cfe: 'ca phe',
  ts: 'tra sua',
  trasua: 'tra sua',
  st: 'sinh to',
  sto: 'sinh to',
  ck: 'chuyen khoan',
  stk: 'so tai khoan',
};
// Xưng hô theo tên (ý chủ quán): tên rõ nam → "anh", rõ nữ → "chị"; tên dùng cho cả hai (Minh, Anh, Linh, Hà…) hoặc lạ → null (gọi "anh/chị").
// "Văn" ở tên lót → nam, "Thị" → nữ. Tên gọi = chữ cuối.
const MALE =
  'Tuấn Hùng Dũng Cường Huy Khoa Khang Phúc Long Nam Quân Đức Thắng Trung Hiếu Hoàng Sơn Tùng Vinh Việt Đạt Duy Hưng Kiên Lâm Lộc Luân Nhân Phong Quang Tài Thịnh Toàn Trí Vũ Khải Hào Tín Trọng Chiến Công Định Hậu Thuận Vương Bách Cảnh Chính Danh Hiển Huân Khiêm Kiệt Lực Lượng Mạnh Nghĩa Nhật Phát Quốc Quý Sang Sĩ Tấn Thông Thức Tiến Trường Tường Huỳnh Hải Bảo Hoà Hòa Thái Toản Tú Đông Nguyên Khôi Phước Lợi Đăng Hiệp Phú Thiện Thành Tân Vĩnh Hữu Nghị Quyết Thọ Triết Trực Vĩ Vỹ Thiên Đại Điền Kỳ Nhựt Sỹ Thạch Bằng Cương Tâm_'.split(
    ' ',
  );
const FEMALE =
  'Lan Hoa Hương Hằng Hạnh Huyền Mai My Nga Nhung Oanh Quỳnh Thảo Thu Thủy Thuỷ Trang Trinh Tuyết Uyên Vân Vy Yến Loan Liên Dung Diệp Giao Hiền Hồng Kiều Lệ Ly Nhi Nhàn Như Phượng Thơm Thắm Thương Tiên Trâm Ngân Hân Diễm Duyên Đào Hảo Cúc Huệ Khuê Lụa Miên Nguyệt Nhiên Nương Sen Xuyến Thùy Thuỳ Ngọc Diệu Chi Kim Mỹ Nhã Quyên Sương Thoa Thúy Thuý Thư Thy Trà Trúc Tuyền Vi Châm Gấm Hường Ngát Quế Hiên Ngà Hà_'.split(
    ' ',
  );
// "_" ở cuối = tên dùng cho cả hai giới, không đoán (Tâm, Hà)
const norm = (x: string) => x.normalize('NFC').toLowerCase();
const EXACT = new Map<string, 'anh' | 'chị'>();
for (const n of MALE) if (!n.endsWith('_')) EXACT.set(norm(n), 'anh');
for (const n of FEMALE) if (!n.endsWith('_')) EXACT.set(norm(n), 'chị');
const LOOSE = new Map<string, 'anh' | 'chị' | null>();
for (const [n, t] of EXACT) {
  const k = fold(n);
  LOOSE.set(k, LOOSE.has(k) && LOOSE.get(k) !== t ? null : t);
} // không dấu: "dung" = Dũng hay Dung → không đoán
export function titleFor(name: any): 'anh' | 'chị' | null {
  const w = norm(String(name || ''))
    .replace(/[^\p{L}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (!w.length || w.length > 5) return null;
  const mid = w.slice(1, -1).map(fold);
  if (w.length >= 3 && mid.includes('thi')) return 'chị';
  if (w.length >= 3 && mid.includes('van')) return 'anh';
  const last = w.at(-1)!;
  return last === fold(last) ? (LOOSE.get(last) ?? null) : (EXACT.get(last) ?? null); // không dấu → chỉ đoán khi không trùng tên giới kia
}
// Cách gọi khách trong tin nhắn: tên rõ nam / nữ → "anh Tuấn" / "chị Lan" (short: "anh" / "chị"); không rõ → "mình"
export function callGuest(name: any): { full: string; short: string } {
  const t = titleFor(name);
  const last =
    String(name || '')
      .trim()
      .split(/\s+/)
      .at(-1) || '';
  return t && last
    ? { full: t + ' ' + last[0]!.toUpperCase() + last.slice(1), short: t }
    : { full: 'mình', short: 'mình' };
}
// Chữ AI tự học (bảng ai_shorthand), nạp vào đây để bộ đọc viết tắt dùng chung với bảng SHORT có sẵn
const LEARNED = new Map<string, string>();
export function learnShort(term: string, meaning: string) {
  const k = fold(term).trim();
  if (/^[a-z0-9]{1,15}$/.test(k) && !SHORT[k])
    LEARNED.set(
      k,
      fold(meaning)
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    );
}
export function expandShort(text: any) {
  return fold(text)
    .replace(/([a-z])\1{2,}/g, '$1') // "okkkk", "đượccc", "nhaaa" → 1 chữ
    .replace(/\bbn\s+(?=tien|k\b|nghin|ngan|ng\b|cai|phan|suat|ly|dia|to|km|nguoi)/g, 'bao nhieu ') // "bn tiền" = bao nhiêu, "bn ơi" = bạn
    .replace(/\bmay\s+h\b/g, 'may gio')
    .replace(/\b(\d{1,2})\s*h(?:\s*(\d{2}))?\b/g, (_m, h, mm) => h + ' gio' + (mm ? ' ' + mm : ''))
    .replace(/(?<![a-z0-9])[a-z0-9]*[a-z][a-z0-9]*(?![a-z0-9])/g, (w) => SHORT[w] ?? LEARNED.get(w) ?? w)
    .replace(/\s+/g, ' ')
    .trim(); // chỉ thay cả từ: "20k" giữ nguyên
}

// Dấu hiệu trong câu AI/lễ tân đã nói, dùng để biết cuộc trò chuyện đang ở bước nào.
export const MARK = {
  offer: /có muốn em đặt (xe đón|dịch vụ này)|would you like me to book (the pickup|this service)/i,
  pickupAsk: /giờ hạ cánh|landing time/i,
  pickupNoted: /lễ tân bên em sẽ xác nhận xe|will confirm the car/i,
  askName: /họ (và )?tên|xin (?:\S+ )?tên|full name|your name/i,
  askPhone: /số điện thoại|phone number/i,
  askCountry: /quốc tịch|người Việt Nam hay|nationality/i,
  bookingDone: /sẽ gửi mã QR đặt cọc|send you the deposit QR/i,
  askDates: /ngày (nào|ở|nhận)|mấy người|bao nhiêu (người|khách)|which dates|how many guests/i,
  roomList: /ưng phòng nào|chọn phòng|bên em còn|which room would you like/i,
};

export type Turn = { role: string; content: string; tool_name?: string | null; tool_payload?: any };
export type Room = {
  room_type_id: string;
  name: string;
  description?: string;
  max_adults: number;
  total_price?: number;
  nights?: number;
  tags?: string[];
  base_price?: number;
  pets_allowed?: boolean;
};
export type Extracted = {
  full_name?: string;
  phone?: string;
  country?: string;
  id_type?: 'cccd' | 'passport';
  check_in_date?: string;
  check_out_date?: string;
  adults?: number;
  room_type_id?: string;
};

// Phòng khách đang nhắc tới (theo tên hoặc đặc điểm như "đôi", "gia đình", "bungalow", "bồn tắm").
// Khách gõ có dấu thì so khớp CÓ dấu, để "đổi ngày" / "view đồi" không bị hiểu nhầm thành "phòng đôi";
// khách gõ không dấu thì mới so khớp bỏ dấu.
export function matchRoom(rooms: Room[], text: string) {
  const marked = /[à-ỹđ]/i.test(String(text || '')),
    norm = (s: any) =>
      marked
        ? String(s || '')
            .normalize('NFC')
            .toLowerCase()
        : fold(s);
  const q = norm(text),
    stop = new Set(['phong', 'phòng', 'co', 'có', 'va', 'và', 'cho', 'view']);
  let best: Room | undefined,
    score = 0;
  const hasWord = (w: string) =>
    new RegExp(`(?<![\\p{L}0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}0-9])`, 'u').test(q);
  for (const r of rooms) {
    const words = [
      ...new Set([
        ...(norm(r.name).match(/[\p{L}0-9]+/gu) || []),
        ...(r.tags || []).flatMap((t) => norm(t).match(/[\p{L}0-9]+/gu) || []),
      ]),
    ].filter((w) => (!stop.has(w) && w.length >= 3) || w === 'doi' || w === 'đôi');
    const phrases = [norm(r.name), ...(r.tags || []).map(norm)];
    const s = phrases.filter((p) => p && q.includes(p)).length * 3 + words.filter(hasWord).length;
    if (s > score) {
      score = s;
      best = r;
    }
  }
  return score > 0 ? best : undefined;
}

// Quốc tịch → mã 2 chữ (danh sách giống ô "Quốc gia" trong bảng).
export const COUNTRY_CODES =
  'VN US GB FR DE JP KR CN TW HK SG TH MY ID PH KH LA MM AU NZ CA IN RU IT ES NL BE CH AT SE NO DK FI IE PT PL CZ HU GR TR IL AE SA QA EG ZA NG KE MA BR AR CL CO PE MX UA RO BG HR RS SK SI LT LV EE IS LU MT CY BD PK LK NP MN KZ UZ BN TL MO'.split(
    ' ',
  );
const ALIASES: [string, string][] = [
  ['viet nam', 'VN'],
  ['vietnam', 'VN'],
  ['viet', 'VN'],
  ['vn', 'VN'],
  ['vietnamese', 'VN'],
  ['my', 'US'],
  ['hoa ky', 'US'],
  ['usa', 'US'],
  ['us', 'US'],
  ['american', 'US'],
  ['anh quoc', 'GB'],
  ['vuong quoc anh', 'GB'],
  ['uk', 'GB'],
  ['british', 'GB'],
  ['english', 'GB'],
  ['phap', 'FR'],
  ['french', 'FR'],
  ['duc', 'DE'],
  ['german', 'DE'],
  ['nhat', 'JP'],
  ['nhat ban', 'JP'],
  ['japanese', 'JP'],
  ['han', 'KR'],
  ['han quoc', 'KR'],
  ['korean', 'KR'],
  ['trung quoc', 'CN'],
  ['trung', 'CN'],
  ['chinese', 'CN'],
  ['dai loan', 'TW'],
  ['taiwanese', 'TW'],
  ['hong kong', 'HK'],
  ['singapore', 'SG'],
  ['singaporean', 'SG'],
  ['thai', 'TH'],
  ['thai lan', 'TH'],
  ['malaysia', 'MY'],
  ['malaysian', 'MY'],
  ['indonesia', 'ID'],
  ['indonesian', 'ID'],
  ['philippines', 'PH'],
  ['filipino', 'PH'],
  ['campuchia', 'KH'],
  ['cambodian', 'KH'],
  ['lao', 'LA'],
  ['laos', 'LA'],
  ['uc', 'AU'],
  ['australia', 'AU'],
  ['australian', 'AU'],
  ['new zealand', 'NZ'],
  ['canada', 'CA'],
  ['canadian', 'CA'],
  ['an do', 'IN'],
  ['indian', 'IN'],
  ['nga', 'RU'],
  ['russian', 'RU'],
  ['y', 'IT'],
  ['italian', 'IT'],
  ['tay ban nha', 'ES'],
  ['spanish', 'ES'],
  ['ha lan', 'NL'],
  ['dutch', 'NL'],
  ['thuy si', 'CH'],
  ['thuy dien', 'SE'],
  ['ba lan', 'PL'],
  ['israel', 'IL'],
  ['brazil', 'BR'],
  ['mexico', 'MX'],
];
const nameIndex = (() => {
  const m = new Map<string, string>();
  for (const lang of ['vi', 'en'])
    try {
      const dn = new Intl.DisplayNames([lang], { type: 'region' });
      for (const c of COUNTRY_CODES) {
        const n = dn.of(c);
        if (n) m.set(fold(n), c);
      }
    } catch {}
  for (const [a, c] of ALIASES) m.set(a, c);
  return m;
})();
// alone=true: câu trả lời ngay sau câu hỏi quốc tịch, nên cả câu chính là quốc tịch.
export function findCountry(text: string, alone = false) {
  const f = fold(text)
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const keys = [...nameIndex.keys()].sort((a, b) => b.length - a.length);
  const ctxRe = (k: string) =>
    new RegExp(
      `(?:\\bnguoi|\\bquoc tich|\\bden tu|\\btu|\\bfrom|\\bnationality(?: is)?|\\bi am|\\bim|\\bi m)\\s+(?:the\\s+)?${k}\\b|\\b${k}\\s+(?:citizen|passport|national)\\b`,
    );
  for (const k of keys) {
    if (k.length < 2 && !alone) continue;
    if (
      alone
        ? new RegExp(`(^|\\s)${k}(\\s|$)`).test(f)
        : ctxRe(k).test(f) ||
          (k.length >= 6 &&
            new RegExp(`\\b${k}\\b`).test(f) &&
            /(viet nam|vietnam|vietnamese|american|british|french|german|japanese|korean|chinese|australian|canadian|singaporean)/.test(
              k,
            ))
    )
      return nameIndex.get(k);
  }
  return undefined;
}

// So khớp CÓ dấu, để không loại nhầm tên thật như "Phong", "Việt", "Tuấn Anh", "Nhật Minh".
const w = (words: string) => new RegExp(`(?<![\\p{L}])(?:${words})(?![\\p{L}])`, 'iu');
const NAME_STOP = w(
  'người|khách|đang|muốn|cần|hỏi|đặt|phòng|giờ|ngày|đêm|ở|đi|từ|đến|homestay|cảm ơn|ok|oke|okay|vâng|được|không|có|gì|nào|mấy|bao|sao|đâu|thế|giá|thuê|xe|sân bay|chuyến|bay|booking|room|yes|no|thanks|đừng|cay|phở|bún|cơm|cà phê|sinh tố|gỏi|bánh|ship|mang về|bớt|món|gọi|ít|nhiều|nhầm|lộn|sửa|đổi|sai|chốt',
);
function cleanName(raw: string) {
  let s = raw
    .replace(/\+?\d[\d\s().-]{7,}\d/g, ' ')
    .replace(/[,.;:!?()"“”]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  s = s
    .replace(/^(?:dạ|vâng|à|ừ)\s+/iu, '')
    .replace(/^(?:họ\s+(?:và\s+)?tên|tên)(?:\s+(?:mình|tôi|em|của mình|của tôi))?\s*(?:là\s+)?/iu, '')
    .replace(/^(?:mình|tôi|em|anh|chị)\s+(?:tên\s+)?(?:là\s+)?(?=\p{L})/iu, '')
    .replace(/\s+(?:ạ|nhé|nha|nhá|á)$/iu, '')
    .replace(/\s+(?:sđt|sdt|số điện thoại|điện thoại|số)$/iu, '')
    .trim();
  s = s.replace(/^[\s\-–]+|[\s\-–]+$/gu, ''); // "Lê Thái Đăng - 0932…" → bỏ dấu gạch thừa
  if (!/^[\p{L}\s'-]{2,50}$/u.test(s) || s.split(' ').length > 6) return undefined;
  if (NAME_STOP.test(s)) return undefined;
  return s.replace(/(^|[\s-])(\p{L})/gu, (_, a, c) => a + c.toUpperCase());
}
function explicitName(text: string) {
  const m = text.match(
    /(?<!\p{L})(?:họ\s+(?:và\s+)?tên(?:\s+(?:mình|tôi|em|của mình|của tôi))?\s*(?:là|:)?|(?:tên\s+)?người\s+nhận(?:\s+hàng)?\s*(?:là|:|thành)?|(?:tên|ten)\s+(?:mình|tôi|em|anh|chị|minh|toi|chi)\s+(?:là\s+|la\s+)?|(?:tên|ten)\s*(?::|là\s|la\s|thành\s|thanh\s)|(?:tên|ten)\s+(?!(?:quán|quan|món|mon|đường|duong|gì|gi|nước|nuoc|của|cua|giúp|giup|lại|lai|khác|khac)(?!\p{L}))|(?:mình|tôi|em|anh|chị)\s+tên\s+(?:là\s+)?|(?:mình|tôi|em)\s+là\s+|my name is|i['’]m(?!\s+(?:from|in|at|a|an|the|here|looking|interested|going|staying)\b)|this is)\s*([\p{L}][\p{L}\s.'-]{1,60})/iu,
  );
  if (!m) return undefined;
  const cut = m[1].split(
    /[,.!?\d\n]|\s(?:sđt|sdt|số|so|điện thoại|dt|đt|phone|và|nhé|nha|ạ|đến|người|ở|từ|giao|ship|địa chỉ|dia chi|mới đúng)(?![\p{L}])/iu,
  )[0];
  return cleanName(cut);
}
// Tên quận, phường trùng tên người ("Thủ Đức", "Thảo Điền"): không lấy làm tên khách.
const PLACE =
  /^(?:quan|q|phuong|p|duong|hem|tp|thanh pho|huyen|xa|chung cu|toa|lau|tang) |^(?:thu duc|thao dien|tan dinh|an phu|tan phu|phu my hung|bien hoa|binh thanh|phu nhuan|tan binh|go vap|binh tan|ben nghe|ben thanh|da kao|nha be|hoc mon|cu chi|can gio|binh chanh|ho chi minh|sai gon|ha noi|da nang|da lat|hai phong|nguyen cu trinh|cau ong lanh|co giang|cau kho|viet nam)$/;
const NOT_NAME = /^(?:da|vang|so|day|nay|alo|zalo|nha|ne|hotline|call|giao|gap|phone|tel|sdt|dt|ok|lien he)$/;
const CONTACT_LABEL =
  /(?<!\p{L})(?:sđt|sdt|số điện thoại|so dien thoai|điện thoại|dien thoai|đt|dt|phone|zalo)(?!\p{L})\s*:?/giu;
/** Bỏ đúng số điện thoại, giữ con số đứng cạnh ("quận 1 0987 654 321" còn "quận 1"). */
const withoutPhone = (text: string, by: string) =>
  text.replace(PHONE_RUN, (run) => {
    const phone = findPhone(run);
    if (!phone) return run;
    const digits = phone.replace(/\D/g, '').slice(-9).split('').join('[ \\t().-]*');
    return run.replace(new RegExp(`(?:\\+?84|0)?[ \\t().-]*${digits}`), by);
  });
const isPerson = (text: string) =>
  !/\d/.test(text) &&
  !PLACE.test(fold(text).trim()) &&
  !fold(text)
    .split(/\s+/)
    .some((x) => NOT_NAME.test(x));
const contactParts = (text: string) =>
  text
    .split(/[\n,;]|\s[-–]\s/)
    .map((part) => part.trim())
    .filter(Boolean);
/** "Tuấn 0987654321, giao tới …", "12 Lý Tự Trọng q1, hùng, 0933 444 555": chữ đi liền số điện thoại là tên. */
function nameByPhone(text: string) {
  const parts = contactParts(text);
  const at = parts.findIndex((part) => findPhone(part));
  if (at < 0) return undefined;
  const rest = withoutPhone(parts[at]!, ' ').replace(CONTACT_LABEL, ' ').replace(/\s+/g, ' ').trim();
  if (rest) {
    const isWritten = rest.split(' ').length <= 5 && rest.split(' ').every((x) => /^\p{Lu}/u.test(x));
    return isPerson(rest) && (isWritten || titleFor(rest)) ? cleanName(rest) : undefined;
  }
  const near = [parts[at - 1], parts[at + 1]].find((part) => part && isPerson(part) && titleFor(part));
  return near && cleanName(near);
}
/** Ô địa chỉ chỉ giữ địa chỉ: bỏ số điện thoại, tên người nhận và lời nói thêm dính vào. */
export function onlyAddress(raw: string) {
  const name = nameByPhone(raw);
  return withoutPhone(raw, ',')
    .replace(/\s*(?:mới đúng|moi dung|chứ không phải.*|chu khong phai.*)\s*(?:nha|nhé|ạ)?\s*$/iu, '')
    .replace(CONTACT_LABEL, ',')
    .replace(/(?<!\p{L})(?:họ tên|tên|ten|người nhận|nguoi nhan)\s[^,;\n]*/giu, ',')
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter((part) => part && !(name && fold(part) === fold(name)))
    .join(', ')
    .replace(/^(?:là|la|ở|tới|:|-)\s+/iu, '')
    .trim();
}
// khách tự gửi "Trần Văn Hùng 0903 456 789" (chưa ai hỏi): chỉ có tên viết hoa từng chữ + SĐT → phần chữ là họ tên
function namePlusPhone(text: string) {
  text = text.split(/\.\s|\n/)[0]!; // chỉ câu đầu: "John Smith, +1 415 555 0123. I'm from the US"
  if (!findPhone(text)) return undefined;
  const rest = text
    .replace(/\+?\d[\d\s().-]{7,}\d/g, ' ')
    .replace(/(?<![\p{L}])(?:sđt|sdt|số điện thoại|đt|phone)(?![\p{L}])/giu, ' ')
    .replace(/[,.;:\-–]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return /^\p{Lu}\p{Ll}*(?:\s+\p{Lu}\p{Ll}*){1,4}$/u.test(rest) ? cleanName(rest) : undefined;
}
const people = (s: string) => {
  const m = s.match(
    /(\d+)\s*(?:người lớn|người|nguoi|khách|khach|ng\b|pax|adults?|guests?|people|persons?)/i,
  );
  const n = m ? Number(m[1]) : NaN;
  return n >= 1 && n <= 20 ? n : undefined;
};

// Câu quán hỏi dị ứng / lưu ý khi khách gọi món, và câu khách chỉ đáp "có" / "không" (chưa nói chi tiết).
export const ASK_DIET = /dị ứng hay cần lưu ý gì/i;
export const dietNo = (t: string) =>
  /^(da |dạ )?(khong|hong)( co( gi)?| can| di ung)?( gi)?( a| nha| nhe| em| dau| het| ca)*$/.test(
    expandShort(t),
  );
export const dietYes = (t: string) => /^(da |dạ )?co( a| nha| nhe| em| chu| ne)*$/.test(expandShort(t));
// Lưu ý món ăn khách nói (ít cay, không hành, dị ứng tôm, không ăn được…): lấy đúng vế câu có lưu ý (bỏ "cho mình 2",
// "nha"… để "cho mình 2 trà đào ít đá với 1 phở không hành nha" thành "trà đào ít đá · phở không hành"), gộp bằng " · ". Câu khách trả lời ngay sau câu hỏi dị ứng / lưu ý của quán cũng tính (vd. chỉ "tôm" → "Lưu ý: tôm").
// Dùng cho ô "Ghi chú & lưu ý" khi nhân viên bấm "Tích hợp" (khi chưa có khoá AI / AI bận).
const DIET =
  /\b(it|khong|bot|them|nhieu|de rieng) (cay|ot|hanh|ngo|rau|ngot|duong|da|beo|nuoc mam|tieu|toi|mi chinh|bot ngot|tuong)\b|di ung|khong an duoc|khong an\b|an chay|an kieng|kieng\b|khong uong duoc/;
const DIET_LEAD =
  /^(?:(?:cho|lấy|lay|thêm|them|đặt|dat|gọi|goi|order|làm|lam)\s+)?(?:(?:mình|minh|mik|em|tui|tôi|toi|anh|chị|chi)\s+)?(?:(?:\d{1,2}|một|mot|hai|ba|bốn|bon|năm)\s+)?(?:(?:phần|phan|ly|tô|to|cốc|coc|suất|suat|dĩa|dia|chai|lon)\s+)?/iu;
const DIET_TAIL = /(?:[\s,]+(?:nha|nhé|nhe|nhen|ạ|đó|với|luôn|giúp (?:em|mình|anh|chị)))+\s*$/iu;
export function dietNotes(history: Turn[]) {
  const out: string[] = [];
  const add = (note: string) => {
    if (note && !out.some((o) => fold(o) === fold(note))) out.push(note);
  };
  let asked = false;
  for (const t of history) {
    if (t.role === 'ai' || t.role === 'staff') asked = ASK_DIET.test(t.content);
    if (t.role !== 'guest') continue;
    for (const s of String(t.content).split(/[.!?\n]+/)) {
      const x = s.trim().replace(/[,\s]+$/, '');
      if (!x || x.length > 120 || dietNo(x) || dietYes(x)) continue;
      let found = false;
      // vế câu: ngăn bằng dấu phẩy, hoặc "với / và" đứng trước số lượng ("ít đá với 1 phở")
      for (const part of x.split(/[,;]|\s+(?:với|voi|và|va)\s+(?=\d|(?:một|mot|hai|ba)\s)/iu)) {
        const clause = part.trim().replace(DIET_TAIL, '').replace(DIET_LEAD, '').trim();
        if (clause && DIET.test(expandShort(clause))) {
          add(clause);
          found = true;
        }
      }
      // khách trả lời bằng tên, SĐT, địa chỉ: không phải lưu ý món
      const isContact = findPhone(x) || /(?<!\p{L})(?:giao|ship|địa chỉ|tên)(?!\p{L})/iu.test(x);
      if (!found && asked && !isContact) add('Lưu ý: ' + x);
    }
    asked = false;
  }
  return out.join(' · ');
}
export function extractFromChat(
  history: Turn[],
  rooms: Room[],
  inferDates: (t: string) => { check_in: string; check_out: string } | undefined,
): Extracted {
  const out: Extracted = {};
  let lastAi = '';
  for (const t of history) {
    if (t.role === 'tool' && t.tool_name === 'check_available_rooms' && t.tool_payload?.arguments) {
      const a = t.tool_payload.arguments;
      if (/^\d{4}-\d{2}-\d{2}$/.test(a.check_in) && /^\d{4}-\d{2}-\d{2}$/.test(a.check_out)) {
        out.check_in_date = a.check_in;
        out.check_out_date = a.check_out;
      }
      continue;
    }
    if (t.role === 'ai' || t.role === 'staff') {
      lastAi = t.content;
      continue;
    }
    if (t.role !== 'guest') continue;
    const text = t.content,
      f = fold(text);
    // Họ tên: câu nói rõ ("tên mình là…") hoặc câu trả lời ngay sau khi được hỏi họ tên.
    const named =
      explicitName(text) ||
      nameByPhone(text) ||
      (MARK.askName.test(lastAi) && !/[?]/.test(text)
        ? cleanName(
            text
              .replace(/\+?\d[\d\s().-]{7,}\d/g, ' ')
              .split(/[,;\n]|\.\s/)
              .map((x) => x.trim())
              .find(Boolean) || '',
          )
        : undefined) ||
      namePlusPhone(text);
    if (named) out.full_name = named;
    const phone = findPhone(text);
    if (phone) out.phone = phone;
    const country = findCountry(text, MARK.askCountry.test(lastAi) && text.length < 40);
    if (country) out.country = country;
    if (/căn cước|cccd|cmnd|chứng minh/i.test(text)) out.id_type = 'cccd';
    else if (/hộ chiếu|passport/i.test(text)) out.id_type = 'passport';
    // Ngày ở: bỏ qua ngày giờ chuyến bay khi đang hỏi giờ hạ cánh.
    if (!(MARK.pickupAsk.test(lastAi) && !MARK.pickupNoted.test(lastAi))) {
      const d = inferDates(text);
      if (d) {
        out.check_in_date = d.check_in;
        out.check_out_date = d.check_out;
      }
    }
    const n = people(text);
    if (n) out.adults = n;
    // Loại phòng: chỉ khi khách chọn/đặt, hoặc trả lời ngay sau danh sách phòng.
    if (
      rooms.length &&
      (/\b(lay|chon|dat|chot|ung|book|giu|thich|lấy)\b/.test(f) || MARK.roomList.test(lastAi))
    ) {
      const r = matchRoom(rooms, text);
      if (r) out.room_type_id = r.room_type_id;
    }
  }
  if (out.country && !out.id_type) out.id_type = out.country === 'VN' ? 'cccd' : 'passport';
  if (out.check_in_date && out.check_out_date && out.check_out_date <= out.check_in_date)
    delete out.check_out_date;
  return out;
}
