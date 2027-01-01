// AI-service: trợ lý AI trả lời khách. Gồm lời dặn AI (systemPrompt), các công cụ AI được gọi (toolDefs / executeTool:
// xem thực đơn, tìm bàn, giữ bàn, lên đơn, báo nhân viên, học chữ viết tắt…), AI dự phòng khi không có khoá (mockAgent)
// và gọi Gemini / Claude / OpenAI (providerAgent). Quy tắc: không giảm giá, không bịa; thiếu thông tin thì hỏi lại quán.
import { expandShort, fold, titleFor, learnShort } from './extract.js';
import { query, withConversationLock } from '../../db.js';
import { guestLanguage, detectGuestLanguage, findPhone } from '../customer/index.js';
import {
  translateToLanguage,
  setNeedsStaff,
  getConversation,
  lastMessageText,
  logTool,
  setMode,
  confirmationAsked,
  askNext,
  settleTransfer,
} from '../inbox/index.js';
import { recordOpenQuestion, ownerTopicOf, ownerAnswer } from './knowledge.js';
import { FnbError } from '../../shared/errors.js';
import { fixNewYear } from '../../shared/security.js';
import { samplesFor } from './samples.js';
import { askDify, DIFY_SHOP, difyCanAnswer, difyReady, difyRest, errorReason } from './dify.js';
import { MAX_PROVIDER_ROUNDS_PER_REPLY } from '../../shared/ai-limits.js';
import { recordAiUsage } from '../tenant/index.js';
import { priceItems, getMenu, getShop, normalizeAiRules, type AiRules } from '../shop/index.js';
import { checkTables, bookTable, bookingsForConversation, bookingAt } from '../booking/index.js';
import {
  createOrder,
  orderDraftFromText,
  wantedFulfillment,
  ordersForConversation,
  latestOrder,
  claimTransfer,
} from '../order/index.js';
import { getProfile, markIntegrated, mergeProfile } from '../customer/index.js';
import { quoteAddress, quoteSoon, shipRuleText, vagueAddress, SHOP_COORD } from '../shipping/index.js';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Báo nhân viên: gắn cờ "Cần nhân viên" cho cuộc chat (hiện ở danh sách + đầu khung chat). Tự tắt khi nhân viên nhắn khách.
export async function flagStaff(conversationId: string | null | undefined, reason: string) {
  if (!conversationId) return;
  await setNeedsStaff(conversationId, reason);
}

// Lời dặn AI của quán (F&B). Quy tắc, giọng văn, kiến thức thêm: sửa trong docs/AI-HOC.md.
export const BOT_NAME = 'YourHearth'; // tên bot chủ dự án đặt; ChatGPT hay Gemini trả lời thì khách cũng chỉ thấy tên này
export const systemPrompt = (
  property: any,
) => `You are ${BOT_NAME}, the online ordering & table-booking assistant of a restaurant/café (F&B)${property?.name ? ' named "' + property.name + '"' : ''}. Today (Vietnam) is ${todayVN()}, tomorrow is ${todayVN(1)}, current time ${nowVN()}.
${aiKnowledge()}`;
// Kiến thức + quy tắc của AI nằm trong docs/AI-HOC.md (chủ quán tự sửa). Đọc lại mỗi lần trả lời nên sửa file là AI biết ngay.
// Bỏ chú thích <!-- --> (lời hướng dẫn cho người sửa) và mục trống.
const AI_HOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../docs/AI-HOC.md');
export function aiKnowledge() {
  return readFileSync(AI_HOC, 'utf8')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^# .*\n/, '')
    .replace(/^## [^\n]*\n\s*(?=^## |(?![\s\S]))/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
// Một mục của docs/AI-HOC.md (vd. ví dụ đọc tên + SĐT cho Tích hợp); không có thì trả chuỗi rỗng.
export function aiSection(heading: string) {
  const m = readFileSync(AI_HOC, 'utf8')
    .replace(/<!--[\s\S]*?-->/g, '')
    .split(/^## /m)
    .find((s) => s.startsWith(heading));
  return m ? m.slice(heading.length).trim() : '';
}
const todayVN = (plusDays = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(
    new Date(Date.now() + plusDays * 86_400_000),
  );
const nowVN = () =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
// Lịch sử hội thoại gửi kèm cho mô hình (để AI nhớ khách đã nói gì), gộp các lượt liền nhau cùng vai.
// Món khớp chữ khách (đã giải viết tắt): đủ mọi chữ của tên món, hoặc ≥ 2 chữ và ≥ nửa tên món ("pho bo" → Phở bò tái)
export function menuMatches(plain: string, menu: any[]) {
  const said = new Set(plain.split(/[^a-z0-9]+/));
  return menu
    .filter((m: any) => {
      const w = fold(String(m.name).replace(/\(.*?\)/g, ''))
        .split(/[^a-z0-9]+/)
        .filter(Boolean);
      const hit = w.filter((x) => said.has(x)).length;
      return w.length > 0 && (hit === w.length || (hit >= 2 && hit * 2 >= w.length));
    })
    .slice(0, 5);
}
// Tên khách gõ kèm số điện thoại ("tuấn 0987654321", "0932915390 - Lê Thái Đăng") → phần chữ là tên
export function nameNextToPhone(text: string) {
  const said =
    /(?:^|[\s,.])t[eê]n(?:\s+(?:m[iì]nh|em|anh|ch[iị]|t[oô]i|kh[aá]ch))?(?:\s+l[aà])?\s*[:\-]?\s+(\p{Lu}?\p{L}+(?:\s+\p{L}+){0,3})/u.exec(
      text,
    ); // "tên Khánh", "tên mình là Hương"
  if (said && !/(?:\+?84|0)\d(?:[\s.\-]?\d){7,9}/.test(text))
    return said[1]!
      .split(/\s+/)
      .filter((w) => !/^(nha|nhé|nhe|ạ|a|đó|sđt|sdt|số)$/i.test(w))
      .join(' ');
  if (!/(?:\+?84|0)\d(?:[\s.\-]?\d){7,9}/.test(text)) return '';
  const filler = new Set(
    'ten sdt so dt dien thoai la cua minh em anh chi da nha nhe a ok oke ho va goi lien he nhan ban dat giup voi nguoi'.split(
      ' ',
    ),
  ); // chữ thừa quanh tên (so sánh không dấu)
  const rest = text
    .replace(/(?:\+?84|0)\d(?:[\s.\-]?\d){7,9}/g, ' ')
    .replace(/[^\p{L}\s]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w && !filler.has(fold(w)));
  return rest.length >= 1 && rest.length <= 4 ? rest.join(' ') : '';
}
// Khách tự xưng: "a muốn đặt bàn", "anh hỏi chút", "c lấy 2 phần", "chị đặt bàn" → anh / chị (tin gần nhất thắng)
export function selfTitle(texts: string[]): 'anh' | 'chị' | null {
  const verb =
    'muon|can|hoi|dat|lay|goi|xin|book|thich|an|uong|toi|den|ghe|di|o|la|chot|dong y|nhan|tinh|cho|co|khong|da|vua|se|dang|nho|ship|order|oder|ten';
  const re = new RegExp(
    '(?:^|[.!?,;\\n]\\s*|\\b(?:thi|nhung|vay|roi|ok|oke|da)\\s+)(a|anh|c|chi|chij)\\s+(?:' + verb + ')\\b',
  );
  // "cho chị 2 cơm gà", "lấy anh 1 phở": khách tự xưng ngay trước số lượng
  const forMe = /\b(?:cho|lay|ban|ship|giao)\s+(a|anh|c|chi)\s+\d/;
  for (const t of [...texts].reverse()) {
    const m = re.exec(fold(t)) || forMe.exec(fold(t));
    if (m) return m[1] === 'a' || m[1] === 'anh' ? 'anh' : 'chị';
  }
  return null;
}
// Khách tự nói giới tính / cách gọi: "mình là con gái", "em là nữ", "gọi mình là chị", "tui là con trai" → chị / anh (tin gần nhất thắng)
export function genderSaid(texts: string[]): 'anh' | 'chị' | null {
  const me = '(?:minh|em|tui|toi|to|tao|t|m|e)';
  const is = me + ' (?:la|cung la|la mot|la 1) ';
  const girl = new RegExp('\\b(?:' + is + '(?:con gai|gai|nu|phu nu)|goi ' + me + ' la (?:chi|c))\\b');
  const boy = new RegExp('\\b(?:' + is + '(?:con trai|trai|nam|dan ong)|goi ' + me + ' la (?:anh|a))\\b');
  for (const t of [...texts].reverse()) {
    const x = fold(t);
    if (girl.test(x)) return 'chị';
    if (boy.test(x)) return 'anh';
  }
  return null;
}
// Khách lớn tuổi tự xưng: "cô muốn mua cháo", "bác đặt bàn", "cho chú 2 phở" → cô / chú / bác. Đọc chữ CÓ DẤU, vì "co" không dấu là "có".
export function elderTitle(texts: string[]): string | null {
  const re =
    /(?:^|[.!?,;\n]\s*|(?:cho|lấy|giao|ship)\s+)(cô|chú|bác)\s+(?:muốn|cần|hỏi|đặt|lấy|gọi|mua|ăn|uống|tới|ghé|xin|\d)/iu;
  for (const t of [...texts].reverse()) {
    const m = re.exec(t.normalize('NFC'));
    if (m) return m[1]!.toLowerCase();
  }
  return null;
}
// Xưng hô theo tên khách (ý chủ quán): tên rõ nam → anh, rõ nữ → chị, tên dùng cho cả hai → "anh/chị <tên>". Khách tự xưng thì theo khách.
async function addressHint(ctx: any, guestTexts: string[]) {
  if (!ctx?.conversation_id) return '';
  const row = {
    full_name: (await getProfile(ctx.conversation_id))?.full_name,
    guest_display_name: (await getConversation(ctx.conversation_id))?.guest_display_name,
  };
  const typed = [...guestTexts].reverse().map(nameNextToPhone).find(Boolean);
  let name = String(row.full_name || typed || row.guest_display_name || '').trim();
  if (/^(khách|guest|user)/i.test(name)) name = '';
  const elder = elderTitle(guestTexts);
  if (elder)
    return `\n(Ghi chú cho AI, khách không thấy: khách lớn tuổi, tự xưng là "${elder}" → gọi khách là "${elder}"${name ? ' ' + name.split(/\s+/).at(-1) : ''}, xưng "con", không dùng "anh/chị", "mình")`;
  const self = genderSaid(guestTexts) || selfTitle(guestTexts); // khách tự nói giới tính / tự xưng → theo khách, hơn cả tên
  if (!name && !self) return '';
  if (self)
    return `\n(Ghi chú cho AI, khách không thấy: khách tự xưng là "${self}" → gọi khách là "${self}"${name ? ' ' + name.split(/\s+/).at(-1) : ''}, xưng "em", dù tên là gì)`;
  const t = titleFor(name),
    call = name
      .split(/\s+/)
      .at(-1)!
      .replace(/^\p{L}/u, (c: string) => c.toUpperCase());
  return t
    ? `\n(Ghi chú cho AI, khách không thấy: tên khách "${name}" → gọi khách là "${t} ${call}" hoặc "${t}", xưng "em"; nếu khách tự xưng khác thì theo cách khách xưng)`
    : `\n(Ghi chú cho AI, khách không thấy: tên khách "${name}" dùng được cho cả nam và nữ → gọi khách là "anh/chị ${call}", xưng "em"; khách tự xưng hay nói giới tính thì theo khách)`;
}
// Lưu thông tin khách tự nói vào hồ sơ: chỉ trường hợp lệ; ghi mốc "đã tích hợp" trước để panel hiện ngay.
async function saveGuestFacts(ctx: any, args: any) {
  const facts: Record<string, string> = {};
  const name = String(args?.full_name || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (name && name.length <= 80 && /^[\p{L}\s.'-]+$/u.test(name)) facts.full_name = name;
  if (args?.phone && validPhone(args.phone)) facts.phone = String(args.phone);
  const country = String(args?.country || '').trim();
  if (/^[A-Za-z]{2}$/.test(country)) facts.country = country.toUpperCase();
  const address = String(args?.address || '').trim();
  if (address && address.length <= 200) facts.address = address;
  if (!Object.keys(facts).length)
    return { saved: false, error: 'Chưa có thông tin hợp lệ để lưu (tên, SĐT, mã quốc gia 2 chữ, địa chỉ).' };
  await markIntegrated(ctx.conversation_id, ctx.property.id);
  await mergeProfile(ctx.conversation_id, ctx.property.id, facts, 'ai');
  return { saved: true, fields: facts };
}

// SĐT Việt Nam: 0 + 9 số (di động / bàn), hoặc +84 / 84 + 9 số; số nước ngoài có "+" thì 8–15 số
export function validPhone(phone: any) {
  const raw = String(phone || '').trim(),
    d = raw.replace(/\D/g, '');
  if (/^0\d{9}$/.test(d) || /^84\d{9}$/.test(d)) return true;
  return raw.startsWith('+') && !d.startsWith('84') && d.length >= 8 && d.length <= 15;
}
// "mai 7h" — 7 giờ sáng và 7 giờ tối đều trong giờ mở cửa, khách chưa nói buổi → nhắc AI hỏi lại, không tự chọn tối
// Khách hỏi đơn / bàn của mình tới đâu, đã nhận tiền chưa, đặt mấy giờ
export const asksOwnStatus = (plain: string) =>
  /\b(don|ban|mon|order)\b[^.?!]{0,25}\b(toi dau|sao roi|the nao roi|xong chua|chua|may gio|luc nao|bao gio|o dau)\b|\b(tra tien|thanh toan|chuyen khoan|nhan tien)\b[^.?!]{0,15}\b(chua|roi)\b|\b(don|ban)\s+(cua\s+)?(minh|em|anh|chi|tui|tao)\b|\b(don|ban)\s*-\s*[a-z0-9]{6}\b/.test(
    plain,
  );
// Đơn / bàn của khách trong cuộc chat này, kèm nghĩa trạng thái bằng tiếng Việt (để AI không hiểu sai "confirmed" là "đang làm")
const ORDER_VI: Record<string, string> = {
  confirmed: 'quán đã nhận đơn, bếp CHƯA làm (KHÔNG được nói đang chuẩn bị / đang làm)',
  preparing: 'bếp đang làm',
  ready: 'món đã xong, chờ lấy / chờ giao',
  delivering: 'shipper đang giao',
  completed: 'đã hoàn tất',
  cancelled: 'đã huỷ',
};
const PAY_VI: Record<string, string> = {
  unpaid: 'chưa thanh toán, nhân viên sẽ gửi mã VietQR',
  qr_sent: 'đã gửi mã VietQR, quán chưa nhận được tiền',
  paid: 'quán đã nhận tiền',
};
const BOOK_VI: Record<string, string> = {
  booked: 'đã giữ bàn',
  seated: 'khách đã vào bàn',
  completed: 'đã xong',
  cancelled: 'đã huỷ',
  no_show: 'khách không đến',
};
// giờ Việt Nam dạng "DD/MM HH:MM" (có năm: "DD/MM/YYYY HH:MM")
function vnClock(t: any, withYear: boolean) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
      .formatToParts(new Date(t))
      .map((x) => [x.type, x.value]),
  );
  return `${p.day}/${p.month}${withYear ? '/' + p.year : ''} ${p.hour}:${p.minute}`;
}
export async function myOrders(conversationId: string) {
  const orders = (await ordersForConversation(conversationId, { limit: 3 })).map((o: any) => ({
    code: o.code,
    status: ORDER_VI[o.status] || o.status,
    payment: PAY_VI[o.payment_status] || o.payment_status,
    fulfillment: o.fulfillment,
    total: Number(o.total),
    items: (o.items || []).map((i: any) => i.qty + ' ' + i.name).join(', '),
    created: vnClock(o.created_at, false),
  }));
  const bookings = (await bookingsForConversation(conversationId, 3)).map((b: any) => ({
    code: b.code,
    status: BOOK_VI[b.status] || b.status,
    party_size: b.party_size,
    at: vnClock(b.booked_at, true),
    guest_name: b.guest_name,
  }));
  return {
    orders,
    bookings,
    note:
      orders.length || bookings.length
        ? 'Trạng thái thật. Giờ giao cụ thể chưa có thì nói sẽ hỏi nhân viên.'
        : 'Khách chưa có đơn / bàn nào trong cuộc chat này: hỏi khách mã đơn.',
  };
}
// AI nói đơn "đang làm / đang giao / đã nhận tiền" trái với hệ thống → thay bằng câu báo đúng trạng thái (chỉ khi khách hỏi đơn của mình)
export async function fixStatusClaims(guest: string, reply: string, conversationId: string) {
  if (!asksOwnStatus(expandShort(guest))) return reply;
  const raw = await latestOrder(conversationId);
  if (!raw) return reply;
  const r = fold(reply);
  const wrong =
    (/dang (chuan bi|lam|nau|che bien)/.test(r) && raw.status !== 'preparing') ||
    (/dang giao|tren duong giao|shipper dang/.test(r) && raw.status !== 'delivering') ||
    (/(da|vua) (nhan|nhan duoc) (tien|thanh toan|chuyen khoan)|da thanh toan( thanh cong| roi|\b)/.test(r) &&
      !/chua thanh toan/.test(r) &&
      raw.payment_status !== 'paid');
  if (!wrong) return reply;
  const st: Record<string, string> = {
    confirmed: 'quán đã nhận đơn, bếp sẽ làm ngay',
    preparing: 'bếp đang làm món',
    ready: 'món đã xong',
    delivering: 'shipper đang giao',
    completed: 'đơn đã hoàn tất',
    cancelled: 'đơn đã huỷ',
  };
  const pay: Record<string, string> = {
    unpaid: 'đơn chưa thanh toán, nhân viên sẽ gửi mã VietQR cho mình ngay',
    qr_sent: 'quán đã gửi mã VietQR, chưa nhận được tiền ạ',
    paid: 'quán đã nhận tiền rồi ạ',
  };
  return `Dạ đơn ${raw.code}: ${st[raw.status] || raw.status}, ${pay[raw.payment_status] || raw.payment_status} 😊`;
}
// AI tự khen món bằng điều quán chưa nói ("rất được yêu thích", "bán chạy nhất", "phù hợp cho các bé") → bỏ cụm đó trước khi gửi khách.
const UNVERIFIED_CLAIM =
  /\s+(?:(?:rất|khá|cũng)\s+)?(?:được\s+(?:rất\s+)?(?:nhiều\s+)?(?:(?:thực\s+)?khách\s+)?(?:yêu thích|ưa chuộng|chọn|gọi)(?:\s+nhiều)?(?:\s+nhất)?|bán chạy(?:\s+nhất)?(?:\s+(?:của\s+)?quán)?|phù hợp (?:cho|với)\s+[^,.!?]{1,25}?)(?=\s*(?:ạ|nha|nhé|như\s|[,.!?]|$))/giu;
export function fixUnverifiedClaims(reply: string) {
  return reply
    .replace(/(^|(?<=[.!?]\s))[^.!?]*\sđều được[^.!?]*(?:yêu thích|ưa chuộng)[^.!?]*[.!?]\s*/giu, '') // "các món đều được yêu thích." → bỏ cả câu
    .replace(UNVERIFIED_CLAIM, '');
}
// AI nói sai giá món ("trà đào 40.000đ" mà thực đơn 45.000đ) → sửa về giá thực đơn trước khi gửi khách.
// Chỉ sửa giá đứng ngay sau tên món; "2 phở bò 130.000đ" (giá theo số lượng) là đúng, không đụng.
export function fixMenuPrices(reply: string, menu: { name: string; price: number }[]) {
  let low = '';
  const at: number[] = []; // vị trí chữ trong câu gốc của từng chữ đã bỏ dấu
  [...reply].reduce((i, ch) => {
    for (const c of fold(ch)) ((low += c), at.push(i));
    return i + ch.length;
  }, 0);
  const keys = (m: { name: string }) => {
    const full = fold(m.name).replace(/\s*\(.*?\)/g, ''),
      short = full.split(/\s+/).slice(0, 2).join(' ');
    const unique = menu.filter((x) => fold(x.name).startsWith(short)).length === 1;
    return unique && short !== full ? [full, short] : [full];
  };
  const fixes: { from: number; to: number; text: string }[] = [];
  for (const m of menu)
    for (const k of keys(m)) {
      const re = new RegExp('(?:^|[^a-z])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z])', 'g');
      for (let hit; (hit = re.exec(low));) {
        const end = hit.index + hit[0].length,
          tail = /^[^.?!;,\n\d]{0,14}?(\d{1,3}(?:[.,]\d{3})+|\d{1,4}k)(?![\d.,]*\d)/.exec(low.slice(end));
        if (!tail) continue;
        const said = tail[1]!.endsWith('k')
            ? Number(tail[1]!.slice(0, -1)) * 1000
            : Number(tail[1]!.replace(/[.,]/g, '')),
          qty = Number(
            (/(\d+)\s*(?:x|×)?\s*(?:phan|to|ly|suat|dia|chen|coc|cai|hop)?\s*[^a-z\d]?$/.exec(
              low.slice(0, hit.index + 1),
            ) || [])[1] || 1,
          );
        if (said === m.price || said === m.price * qty || fixes.some((f) => f.from === end + tail.index))
          continue;
        // tổng của nhiều món ("2 phở, 1 bánh flan tổng 155.000đ", "2 phở and 1 flan is 155.000"): không phải giá món đứng cuối
        const before = low
          .slice(0, hit.index + 1)
          .split(/[.!?;\n](?!\d)|\d{1,3}(?:[.,]\d{3})+|\d{1,4}k\b/)
          .at(-1)!;
        const listed = menu.some((x) => x !== m && keys(x).some((name) => before.includes(name)));
        if (listed || /\b(tong|total|het|tat ca|cong lai|altogether)\b/.test(before + tail[0])) continue;
        if (qty > 1) continue; // không chắc đó là giá một phần hay cả phần → để nguyên
        const from = end + tail[0].length - tail[1]!.length;
        fixes.push({
          from: at[from]!,
          to: at[from + tail[1]!.length - 1]! + 1,
          text: tail[1]!.endsWith('k') ? m.price / 1000 + 'k' : m.price.toLocaleString('vi-VN'),
        });
      }
    }
  return fixes
    .sort((a, b) => b.from - a.from)
    .filter((f, i, all) => !all.slice(0, i).some((g) => g.from === f.from))
    .reduce((s, f) => s.slice(0, f.from) + f.text + s.slice(f.to), reply);
}
export function ambiguousHour(plain: string, recent: string, property: any) {
  const m = /\b(\d{1,2}) gio\b/.exec(plain);
  if (!m) return '';
  const h = Number(m[1]);
  if (h < 1 || h > 11) return '';
  if (/\b(sang|trua|chieu|toi|dem|khuya|am|pm|morning|evening|tonight)\b/.test(plain + ' ' + recent))
    return '';
  const hm = (v: any, d: number) => {
    const x = /^(\d{1,2})/.exec(String(v || ''));
    return x ? Number(x[1]) : d;
  };
  const open = hm(property?.open_time, 7),
    close = hm(property?.close_time, 22);
  return h >= open && h + 12 < close + 1
    ? `\n(Ghi chú cho AI, khách không thấy: khách nói "${h} giờ" nhưng chưa rõ sáng hay tối — cả ${h}:00 và ${h + 12}:00 đều trong giờ mở cửa. Hỏi lại "${h} giờ sáng hay ${h} giờ tối ạ?" trước khi kiểm tra / giữ bàn.)`
    : '';
}
// Nạp chữ viết tắt quán đã học (mỗi phút đọc lại một lần)
let learnedAt = 0;
async function loadLearned(propertyId: string) {
  if (Date.now() - learnedAt < 60_000) return;
  learnedAt = Date.now();
  for (const r of (
    await query<any>(
      'select term,meaning from svc_ai.ai_shorthand where property_id=$1 order by id desc limit 500',
      [propertyId],
    )
  ).rows)
    learnShort(r.term, r.meaning);
}
// đã biết cách gọi khách (khách tự xưng / tự nói giới tính / tên rõ nam nữ) → 'anh' / 'chị' / …; chưa biết → null
async function callTitle(ctx: any, message: string) {
  if (!ctx?.conversation_id) return null;
  const { loadHistory } = await import('./knowledge.js');
  const said = [
    ...(await loadHistory(ctx.conversation_id)).filter((t) => t.role === 'guest').map((t) => t.content),
    message,
  ];
  const name =
    (await getProfile(ctx.conversation_id))?.full_name ||
    [...said].reverse().map(nameNextToPhone).find(Boolean);
  return genderSaid(said) || selfTitle(said) || titleFor(name) || null;
}
// câu từ chối gọi khách đúng như cả cuộc chat (đã gọi "chị Thảo" thì không quay về "mình")
async function declineFor(lang: string, ctx: any, message: string) {
  const text = decline(lang, ctx?.conversation_id),
    t = lang === 'vi' ? await callTitle(ctx, message).catch(() => null) : null;
  return t ? text.replace(/Mình/g, t[0]!.toUpperCase() + t.slice(1)).replace(/mình/g, t) : text;
}
async function chatHistory(ctx: any, message: string) {
  if (ctx?.property?.id) await loadLearned(ctx.property.id).catch(() => {});
  const { loadHistory } = await import('./knowledge.js');
  const rawTurns = (await loadHistory(ctx?.conversation_id))
    .filter((t) => (t.role === 'guest' || t.role === 'ai' || t.role === 'staff') && t.content.trim())
    .slice(-20);
  const contextLimit = Math.max(
    4_000,
    Math.min(40_000, Math.floor(Number(process.env.AI_MAX_CONTEXT_CHARS) || 16_000)),
  );
  let remaining = contextLimit;
  const turns = rawTurns
    .slice()
    .reverse()
    .flatMap((t) => {
      if (remaining <= 0) return [];
      const content = String(t.content).slice(-remaining);
      remaining -= content.length;
      return [{ role: t.role === 'guest' ? 'user' : 'assistant', content }];
    })
    .reverse();
  if (turns.length && turns.at(-1)!.role === 'user' && turns.at(-1)!.content.trim() === message.trim())
    turns.pop();
  // khách viết tắt / không dấu → gửi kèm bản đã giải nghĩa để AI khỏi đoán ("cf sua da" = cà phê sữa đá)
  const plain = expandShort(message);
  let hint =
    plain !==
    fold(message)
      .replace(/([a-z])\1{2,}/g, '$1')
      .replace(/\s+/g, ' ')
      .trim()
      ? `\n(Ghi chú cho AI, khách không thấy: khách viết tắt / không dấu, đọc là "${plain}")`
      : '';
  // món trong thực đơn khớp chữ khách viết → nói rõ cho AI, để AI không bảo "quán không có" món đang bán
  const dishes = ctx?.property?.id ? menuMatches(plain, await getMenu(ctx.property.id)) : [];
  if (dishes.length)
    hint += `\n(Ghi chú cho AI, khách không thấy: thực đơn ĐANG CÓ món khớp với tin khách: ${dishes.map((m: any) => m.name + ' ' + m.price.toLocaleString('vi-VN') + 'đ').join('; ')})`;
  hint += await addressHint(ctx, [...turns.filter((t) => t.role === 'user').map((t) => t.content), message]);
  // khách hỏi đơn / bàn của mình → code tra sẵn trạng thái thật đưa cho AI (AI hay quên gọi my_orders rồi đoán "đang chuẩn bị")
  if (asksOwnStatus(plain) && ctx?.conversation_id)
    hint +=
      '\n(Ghi chú cho AI, khách không thấy: TRẠNG THÁI THẬT trong hệ thống, chỉ trả lời theo đây, không thêm "đang chuẩn bị" / "đang giao" / "đã nhận tiền" nếu ở đây không ghi: ' +
      JSON.stringify(await myOrders(ctx.conversation_id)) +
      ')';
  hint += ambiguousHour(
    plain,
    [...turns.slice(-4).map((t) => t.content)].map(expandShort).join(' '),
    ctx?.property,
  );
  const out: { role: string; content: string }[] = [];
  for (const m of [...turns, { role: 'user', content: message + hint }]) {
    const last = out.at(-1);
    if (last && last.role === m.role) last.content += '\n' + m.content;
    else out.push({ ...m });
  }
  while (out[0]?.role === 'assistant') out.shift();
  return out;
}
// Khách xin giảm giá: quy tắc chủ quán là không giảm giá → trả lời cố định theo ngôn ngữ của khách.
export const NO_DISCOUNT: Record<string, string> = {
  vi: 'Dạ giá món của quán là giá niêm yết, hiện chưa có chương trình giảm giá, mong mình thông cảm giúp em ạ.',
  en: 'Our menu prices are fixed and there is no discount at the moment. Thank you for understanding.',
  ko: '메뉴 가격은 정가이며 현재 할인 행사는 없습니다. 양해 부탁드립니다.',
  zh: '本店菜品均按标价出售，目前没有折扣活动，感谢您的理解。',
  ja: 'メニューは定価でのご提供となり、現在割引はございません。ご了承ください。',
};
// Keep the existing test and integration contract while centralizing the discount response.
export const guestQuestions = Object.fromEntries(
  Object.entries(NO_DISCOUNT).map(([lang, fixed]) => [lang, { fixed }]),
);
export const toolDefs = [
  {
    name: 'learn_shorthand',
    description:
      'Lưu một chữ viết tắt / viết sai / tiếng lóng MỚI của khách mà bạn hiểu chắc chắn nghĩa (vd. "hok" = "không", "nhìu" = "nhiều", "cf" = "cà phê"), để lần sau hiểu ngay. Không lưu chữ bình thường, không lưu khi chưa chắc.',
    input_schema: {
      type: 'object',
      properties: {
        term: { type: 'string', description: 'Chữ khách viết, đúng như khách gõ, 1 từ' },
        meaning: { type: 'string', description: 'Nghĩa tiếng Việt có dấu' },
      },
      required: ['term', 'meaning'],
    },
  },
  {
    name: 'my_orders',
    description:
      'Tra đơn món và bàn đã đặt của khách TRONG cuộc chat này (mã, trạng thái, giờ, tiền, đã thanh toán chưa). Gọi khi khách hỏi đơn/bàn của mình tới đâu, mấy giờ, đã nhận tiền chưa. Không đoán trạng thái.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'update_guest_profile',
    description:
      'Lưu ngay vào hồ sơ khách những gì KHÁCH VỪA TỰ NÓI trong chat: họ tên, số điện thoại, quốc gia (mã 2 chữ, vd VN, US), địa chỉ giao hàng. Gọi ngay khi khách đưa thông tin, chỉ gửi trường khách đã nói. Không đoán, không lấy tên tài khoản chat.',
    input_schema: {
      type: 'object',
      properties: {
        full_name: { type: 'string' },
        phone: { type: 'string' },
        country: { type: 'string', description: 'Mã quốc gia 2 chữ, vd VN' },
        address: { type: 'string' },
      },
    },
  },
  {
    name: 'guest_says_paid',
    description:
      'Khách nói đã chuyển khoản / đã ck / đã thanh toán cho đơn của mình. Ghi lại để lễ tân kiểm tra tài khoản; quán CHƯA xác nhận đã nhận tiền.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'get_menu',
    description: 'Thực đơn hiện có của quán: danh mục, tên món, mô tả, giá (VND).',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'price_items',
    description:
      'Tính đúng tổng tiền các món theo thực đơn. Gọi mỗi khi khách hỏi giá từ 2 món hoặc 2 phần trở lên ("hết nhiêu", "tổng bao nhiêu", "how much for…"). Chỉ tính tiền, không lên đơn.',
    input_schema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: { name: { type: 'string' }, qty: { type: 'integer' } },
            required: ['name', 'qty'],
          },
        },
      },
      required: ['items'],
    },
  },
  {
    name: 'check_tables',
    description: 'Kiểm tra bàn trống cho ngày/giờ/số người (giờ Việt Nam).',
    input_schema: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'YYYY-MM-DD' },
        time: { type: 'string', description: 'HH:MM 24h' },
        party_size: { type: 'integer' },
        area: { type: 'string' },
      },
      required: ['date', 'time', 'party_size'],
    },
  },
  {
    name: 'book_table',
    description:
      'Giữ bàn sau khi khách xác nhận. Chọn bàn trống nhỏ nhất đủ chỗ. Khách đặt trước món ăn tại quán thì gửi kèm items (không gọi create_order nữa).',
    input_schema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              qty: { type: 'integer' },
              note: {
                type: 'string',
                description:
                  'Yêu cầu riêng cho món khách nói, ghi nguyên văn: ít đá, ít ngọt, nóng, size L, không hành, không cay…',
              },
            },
            required: ['name', 'qty'],
          },
        },
        date: { type: 'string' },
        time: { type: 'string' },
        party_size: { type: 'integer' },
        area: { type: 'string' },
        guest_name: { type: 'string' },
        guest_phone: { type: 'string' },
        notes: {
          type: 'string',
          description:
            'Yêu cầu khách nói cho buổi đặt bàn: ghế em bé, sinh nhật, mang bánh kem, dị ứng, kiêng…',
        },
      },
      required: ['date', 'time', 'party_size', 'guest_name', 'guest_phone'],
    },
  },
  {
    name: 'quote_delivery',
    description:
      'Tính phí ship cho đơn giao tận nơi: đưa địa chỉ khách → quãng đường (km) từ quán + phí ship. Gọi khi khách hỏi phí ship; dùng đúng phí trả về. Khách đã gọi món thì gửi kèm items để có tổng cả món và ship.',
    input_schema: {
      type: 'object',
      properties: {
        address: { type: 'string', description: 'Địa chỉ giao hàng khách đưa' },
        items: {
          type: 'array',
          description: 'Các món khách đang đặt (tên đúng thực đơn, số lượng)',
          items: {
            type: 'object',
            properties: { name: { type: 'string' }, qty: { type: 'integer', minimum: 1 } },
            required: ['name', 'qty'],
          },
        },
      },
      required: ['address'],
    },
  },
  {
    name: 'create_order',
    description:
      'Lên đơn món sau khi khách xác nhận. Giá do server tính từ thực đơn. Đơn giao tận nơi (delivery): chỉ báo nhân viên lên đơn, không tạo đơn.',
    input_schema: {
      type: 'object',
      properties: {
        fulfillment: { type: 'string', enum: ['takeaway', 'delivery', 'dine_in'] },
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              qty: { type: 'integer' },
              note: {
                type: 'string',
                description:
                  'Yêu cầu riêng cho món khách nói, ghi nguyên văn: ít đá, ít ngọt, nóng, size L, không hành, không cay…',
              },
            },
            required: ['name', 'qty'],
          },
        },
        guest_name: { type: 'string' },
        guest_phone: { type: 'string' },
        address: { type: 'string' },
        date: { type: 'string', description: 'YYYY-MM-DD (nếu khách hẹn giờ)' },
        time: { type: 'string', description: 'HH:MM' },
        notes: {
          type: 'string',
          description:
            'Ghi chú chung cho đơn khách nói: dị ứng, kiêng, muỗng đũa / ống hút, gọi trước khi giao, tầng / cổng…',
        },
      },
      required: ['fulfillment', 'items', 'guest_name', 'guest_phone'],
    },
  },
  {
    name: 'handoff_to_human',
    description: 'Chuyển cuộc hội thoại cho nhân viên quán.',
    input_schema: {
      type: 'object',
      properties: {
        reason: { type: 'string' },
        summary: { type: 'string' },
        guest_phone: { type: 'string' },
      },
      required: ['reason', 'summary'],
    },
  },
];
// Chống AI tạo trùng: cùng cuộc chat, trong 60 phút, cùng món + số lượng + hình thức → trả lại đơn cũ (nhân viên lên đơn tay thì không chặn).
async function sameOrder(propertyId: string, conversationId: string, args: any) {
  // so theo món trong thực đơn: "bánh flan" và "Bánh flan caramel" là một
  const key = (items: any[]) =>
    items
      .map((x: any) => x.menu_item_id + 'x' + x.qty)
      .sort()
      .join('|');
  const want = key(await priceItems(propertyId, args?.items));
  const rows = await ordersForConversation(conversationId, { minutes: 60 });
  const hit = rows.find(
    (o: any) => o.fulfillment === (args?.fulfillment || 'takeaway') && key(o.items || []) === want,
  );
  return hit
    ? { ...hit, already_created: true, notice: 'Đơn này đã được tạo trước đó, không tạo lại.' }
    : null;
}
async function sameBooking(conversationId: string, args: any) {
  const at = `${args?.date}T${String(args?.time || '').slice(0, 5)}:00+07:00`;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(at)) return null;
  const r = await bookingAt(conversationId, at);
  return r ? { ...r, already_created: true, notice: 'Bàn này đã được giữ trước đó, không giữ lại.' } : null;
}
// Khách đã giữ bàn trong ngày đó mà xin giờ khác / số người khác: là ĐỔI bàn, nhân viên làm. AI giữ thêm thì thành hai bàn.
async function bookedThatDay(conversationId: string | undefined, date: unknown) {
  if (!conversationId) return null;
  const dayOf = (at: string) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(at));
  return (
    (await bookingsForConversation(conversationId)).find(
      (b: any) => b.status === 'booked' && dayOf(b.booked_at) === date,
    ) ?? null
  );
}
const changeNotice = (code: string) =>
  `The guest ALREADY holds table booking ${code} on this day. A different time / party size is a CHANGE that only staff can make: do not book again and do not ask the guest to confirm. Call handoff_to_human, then tell the guest the request is noted and staff will confirm it shortly. Never say it has been changed.`;
// Giữ bàn / lên đơn chỉ khi khách đã xác nhận: lượt trước AI phải đọc lại và hỏi "xác nhận" (hoặc đã được nhắc hỏi rồi).
// total: tổng tiền đúng của đơn — AI đọc sai tổng thì phải đọc lại cho khách.
// Tin khách có phải lời đồng ý không ("ok chốt", "đúng rồi", "xác nhận", "yes", "네", "好的"…). "tên Khánh", "0905…", "đổi giờ" → không.
export function guestSaysYes(text: string) {
  // "để hỏi bạn đã": bỏ dấu thành "da", giống "dạ" → bỏ chữ "đã" trước
  const t = expandShort(text.normalize('NFC').replace(/(?<!\p{L})đã(?!\p{L})/giu, ' '));
  if (
    /\b(khong|thoi|huy|doi|chua|sai|nham|cancel|no|not|wait|khoan|de ((em|minh|anh|chi|tui) )?(xem|coi|hoi|suy nghi|tinh)|(nhan|bao|goi) lai( sau)?|de sau|lat nua)\b/.test(
      t,
    ) &&
    !/\b(khong (sao|van de)|ok khong)\b/.test(t)
  )
    return false;
  return (
    /\b(ok(i+|e+|la|ay|ie)?|chot|dung|xac nhan|dong y|duoc|u|uh|um|vang|da|yes|yep|yeah|confirm|confirmed|sure|chuan|len don|dat di|giu ban|lam di|correct|right|perfect|great|nhat tri)\b/.test(
      t,
    ) || /네|예|좋아요|확인|好的|好|是的|对|可以|確認|はい|お願いします/.test(text)
  );
}
const pricesIn = (text: string) =>
  (text.match(/\d{1,3}(?:[.,]\d{3})+/g) || []).map((x) => Number(x.replace(/\D/g, '')));
async function guestConfirmed(conversationId: string, total?: number) {
  const guest = await lastMessageText(conversationId, 'guest');
  if (!guestSaysYes(guest)) return false; // khách chỉ gửi thêm tên / SĐT / đổi ý → chưa phải đồng ý, đọc lại và hỏi xác nhận lần nữa
  const said = await lastMessageText(conversationId, 'ai');
  // đơn mang về: khách phải nghe đúng tổng tiền trước khi đồng ý (đọc lại thiếu tổng → đọc lại lần nữa kèm tổng)
  if (total !== undefined && !pricesIn(said).includes(total)) return false;
  if (/xác nhận|confirm|確認|确认|확인/i.test(said)) return true;
  return confirmationAsked(conversationId);
}
const askConfirm = {
  need_confirmation: true,
  notice:
    'NOTHING was booked or ordered yet. In this reply read back the details (date, time, people, name, phone, dishes; for takeaway also exactly the total given here, never your own sum) in the guest\'s language and ask the guest to confirm, using the word "xác nhận" / "confirm". Do not say it is booked / "đã giữ bàn" / "đã lên đơn" yet. Call this tool again only after the guest agrees.',
};
const sumOf = (xs: any[]) => xs.reduce((t, x) => t + x.price * x.qty, 0);
async function needConfirm(ctx: any, args: any, isAuto: boolean) {
  const isDelivery = args?.fulfillment === 'delivery';
  // đơn giao: nhân viên báo tổng; chế độ AI tự làm thì máy tính luôn phí ship theo bản đồ
  const quote = isDelivery && isAuto ? await shipQuote(args?.address) : null;
  const items = isDelivery && quote?.fee == null ? null : await priceItems(ctx.property.id, args?.items);
  const total = items ? sumOf(items) + (quote?.fee ?? 0) : undefined;
  if (await guestConfirmed(ctx.conversation_id, total)) return null;
  if (items) ctx.readBack = { items, total, args, ship: quote?.fee };
  return { ...askConfirm, ...(total === undefined ? {} : { total_vnd: total }) };
}
const shipQuote = async (address: unknown) =>
  vagueAddress(String(address || '')) ? null : await quoteSoon(String(address || ''));
const READ_WAY: Record<string, string> = { dine_in: 'ăn tại quán', takeaway: 'mang về' };
/** Câu đọc lại đơn / bàn để khách xác nhận. known: món theo thực đơn và tổng tiền máy chủ đã tính (đơn giao chưa rõ phí ship thì chưa có). */
export function readBackText(
  tool: string,
  args: any,
  known?: { items: any[]; total: number; ship?: number },
) {
  const list = (known?.items ?? args.items ?? [])
    .map((x: any) => `${x.qty} ${x.name}${x.note ? ` (${x.note})` : ''}`)
    .join(', ');
  const day = args.date ? ` ngày ${args.date.slice(8, 10)}/${args.date.slice(5, 7)}` : '';
  const parts =
    tool === 'book_table'
      ? [
          `bàn ${args.party_size} người lúc ${args.time}${day}`,
          args.area && `khu ${args.area}`,
          list && `đặt trước ${list}`,
        ]
      : [
          list,
          (args.fulfillment === 'delivery' ? `giao tới ${args.address}` : READ_WAY[args.fulfillment]) +
            (args.time ? ` lúc ${args.time}${day}` : ''),
          known?.ship != null && `phí ship ${known.ship.toLocaleString('vi-VN')}đ`,
          known && `tổng ${known.total.toLocaleString('vi-VN')}đ`,
        ];
  const all = [
    ...parts,
    `${args.guest_name} ${String(args.guest_phone).replace(/^\+84/, '0')}`,
    args.notes && `ghi chú ${args.notes}`,
  ];
  return `Dạ em đọc lại ${tool === 'book_table' ? 'lịch đặt bàn' : 'đơn'}: ${all.filter(Boolean).join(', ')}. Mình xác nhận giúp em nha?`;
}
// AI đọc lại đơn mà thiếu hoặc sai tổng tiền máy chủ đã tính (vd. 163.000đ đọc thành 45.000đ): gửi câu đọc lại đúng thay vào.
// Để vậy thì khách nghe sai tiền, và "ok chốt" của khách cũng không tạo được đơn (xem guestConfirmed).
async function withRightTotal(content: string, ctx: any) {
  if (!ctx.readBack) return withQuotedTotal(content, ctx);
  const { total, args } = ctx.readBack;
  if (pricesIn(content).includes(total)) return content;
  const text = readBackText('create_order', args, ctx.readBack);
  const lang = ctx.conversation_id ? await guestLanguage(ctx.conversation_id) : 'vi';
  return lang === 'vi' ? text : (await translateToLanguage(text, lang)) || text;
}
// Khách hỏi "hết nhiêu": AI phải nói đúng tổng máy chủ vừa tính; nói số khác (260.000đ thành 25.000đ) thì gửi câu đúng thay vào.
async function withQuotedTotal(content: string, ctx: any) {
  const quotes: { items: any[]; total: number; ship?: number }[] = ctx.quotes || [];
  const last = quotes[quotes.length - 1];
  if (!last || quotes.some((q) => pricesIn(content).includes(q.total))) return content;
  const lang = ctx.conversation_id ? await guestLanguage(ctx.conversation_id) : 'vi';
  const dishes = last.items.map((x: any) => `${x.qty} ${x.name}`).join(', ');
  if (lang === 'en' && last.ship)
    return `${dishes} plus ${last.ship.toLocaleString('en-US')} VND delivery: ${last.total.toLocaleString('en-US')} VND in total.`;
  if (lang === 'en')
    return `${dishes}: ${last.total.toLocaleString('en-US')} VND in total. Takeaway or delivery?`;
  const text = last.ship
    ? `Dạ ${dishes}, phí ship ${last.ship.toLocaleString('vi-VN')}đ, tổng cộng ${last.total.toLocaleString('vi-VN')}đ ạ.`
    : `Dạ ${dishes} tổng ${last.total.toLocaleString('vi-VN')}đ ạ. Mình lấy mang về hay giao tận nơi ạ?`;
  return lang === 'vi' ? text : (await translateToLanguage(text, lang)) || text;
}
// Khách dị ứng: AI không được bảo món "không có sữa", "yên tâm dùng" (thực đơn không ghi đủ thành phần).
// Bỏ câu đó, nói nhờ bếp kiểm tra và báo nhân viên thật.
const SAFE_CLAIM =
  /\byen tam\b|\bkhong (?:co|chua|dung) (?:thanh phan )?(?:sua|tom|cua|muc|ca|hai san|dau phong|lac|trung|dau nanh|gluten|bot mi)\b|\b(?:is|are|it's|totally|completely|perfectly) safe\b|\b(?:does not|doesn't|do not|don't) contain\b|\b(?:peanut|dairy|nut|egg|gluten|shellfish)[- ]free\b/;
async function withoutSafeClaim(content: string, message: string, ctx: any) {
  if (!SAFE_CLAIM.test(fold(content))) return content;
  const said = [
    message,
    ...(await chatHistory(ctx, message)).filter((m) => m.role === 'user').map((m) => m.content),
  ];
  if (!/di ung|allerg|intoleran/.test(fold(said.join(' ')))) return content;
  const kept = content.split(/(?<=[.!?])\s+/).filter((line) => !SAFE_CLAIM.test(fold(line)));
  const lang = ctx.conversation_id ? await guestLanguage(ctx.conversation_id) : 'vi';
  const vi = 'Dạ mình bị dị ứng nên để an toàn, em nhờ bếp kiểm tra kỹ thành phần rồi báo mình ngay nha.';
  const check =
    lang === 'vi'
      ? vi
      : lang === 'en'
        ? "Because of the allergy, I'll ask the kitchen to check the ingredients and get back to you shortly."
        : (await translateToLanguage(vi, lang)) || vi;
  if (ctx.conversation_id)
    await flagStaff(
      ctx.conversation_id,
      `Khách dị ứng, cần bếp kiểm tra thành phần: ${message.slice(0, 200)}`,
    );
  return [check, ...kept].join(' ');
}
export async function conversationStillAiControlled(ctx: any): Promise<boolean> {
  if (!ctx?.conversation_id || !ctx?.property?.id) return false;
  const row = (
    await query<any>(
      `select c.mode,c.property_id,
            case when $2::bigint is null then false else exists(
              select 1 from svc_inbox.messages staff
               where staff.conversation_id=c.id and staff.role='staff' and staff.direction='out'
                 and staff.id>$2
            ) end as staff_replied_after
       from svc_inbox.conversations c where c.id=$1 limit 1`,
      [ctx.conversation_id, ctx.messageId || null],
    )
  ).rows[0];
  return !!row && row.property_id === ctx.property.id && row.mode === 'ai' && !row.staff_replied_after;
}

async function executeToolUnlocked(name: string, args: any, ctx: any) {
  if (args?.date) args = { ...args, date: fixNewYear(args.date) };
  await logTool(ctx.conversation_id, `Calling ${name}`, name, { arguments: args });
  try {
    let result: any,
      ask: any = null,
      settled: any = null;
    // Việc chủ quán đã tắt cho AI: không làm, báo nhân viên.
    const rules = ctx.property?.id ? await aiRulesFor(ctx.property.id) : null;
    const isAuto = rules?.manual_integrate === false;
    if (rules && !toolAllowed(name, rules)) {
      result = { error: 'Chủ quán đã tắt việc này cho AI. Hãy nói với khách là nhân viên sẽ hỗ trợ ngay.' };
      await flagStaff(ctx.conversation_id, `Khách cần hỗ trợ việc chủ quán đã tắt cho AI (${name}).`);
      await logTool(ctx.conversation_id, JSON.stringify(result), name, { arguments: args, result });
      return result;
    }
    // Staff may take over while the model is thinking. Block stale AI side effects.
    if (
      [
        'learn_shorthand',
        'book_table',
        'create_order',
        'handoff_to_human',
        'update_guest_profile',
        'guest_says_paid',
      ].includes(name) &&
      !(await conversationStillAiControlled(ctx))
    ) {
      result = { error: 'Cuộc hội thoại hiện do nhân viên phụ trách; không thực hiện thay đổi nào.' };
      await logTool(ctx.conversation_id, JSON.stringify(result), name, { arguments: args, result });
      return result;
    }
    // Quy tắc chủ quán (từ 28/12/2026): khách tự nói tên, SĐT, quốc gia, địa chỉ thì AI lưu thẳng vào hồ sơ và panel hiện ngay.
    // Ô lễ tân đã tự gõ thì AI không ghi đè (mergeProfile nguồn 'ai').
    if (name === 'update_guest_profile') result = await saveGuestFacts(ctx, args);
    else if (
      name === 'guest_says_paid' &&
      isAuto &&
      (settled = await settleTransfer(
        ctx.property.id,
        ctx.conversation_id,
        await lastMessageText(ctx.conversation_id, 'guest'),
      ))
    ) {
      ctx.fixedReply = settled.content;
      result = { noted: true, paid: true, reply: settled.content };
    } else if (name === 'guest_says_paid') {
      const order = await claimTransfer(ctx.property.id, ctx.conversation_id);
      if (!order) result = { error: 'Không có đơn nào đang chờ thanh toán trong cuộc chat này.' };
      else {
        await flagStaff(
          ctx.conversation_id,
          `Khách báo đã chuyển khoản đơn ${order.code}: kiểm tra app ngân hàng rồi bấm "Đã thu tiền".`,
        );
        result = {
          noted: true,
          code: order.code,
          verified: false,
          note: 'Quán CHƯA thấy tiền. Nói với khách: em đã báo quán kiểm tra, nhận được tiền là quán lên món ngay. Không nói đã nhận tiền.',
        };
      }
    } else if (name === 'learn_shorthand') {
      const term = String(args?.term || '')
          .trim()
          .toLowerCase(),
        meaning = String(args?.meaning || '').trim();
      if (!/^[\p{L}\d]{1,15}$/u.test(term) || !meaning || meaning.length > 60 || fold(term) === fold(meaning))
        result = { error: 'Chỉ lưu 1 chữ viết tắt (tối đa 15 ký tự) kèm nghĩa ngắn.' };
      else {
        const guest = await lastMessageText(ctx.conversation_id, 'guest');
        if (
          !fold(guest)
            .split(/[^a-z0-9]+/)
            .includes(fold(term))
        )
          result = { error: 'Chữ này không có trong tin khách vừa gửi, không lưu.' };
        else if (!(await conversationStillAiControlled(ctx))) {
          result = { error: 'Nhân viên vừa tiếp quản cuộc hội thoại; không lưu nội dung học.' };
        } else {
          await query(
            'insert into svc_ai.ai_shorthand(property_id,term,meaning,example) values($1,$2,$3,$4) on conflict(property_id,term) do update set meaning=excluded.meaning,example=excluded.example',
            [ctx.property.id, term, meaning, guest.slice(0, 200)],
          );
          learnShort(term, meaning);
          result = { saved: true, term, meaning };
        }
      }
    } else if (name === 'my_orders') result = await myOrders(ctx.conversation_id);
    else if (
      (name === 'book_table' || name === 'create_order') &&
      args?.guest_phone &&
      !validPhone(args.guest_phone)
    )
      result = {
        error: `Số điện thoại "${args.guest_phone}" chưa đúng (số Việt Nam có 10 chữ số, bắt đầu bằng 0, hoặc +84). Chưa giữ bàn / lên đơn: xin khách gửi lại số điện thoại, không đọc lại số sai.`,
      };
    else if (name === 'get_menu') result = await getMenu(ctx.property.id);
    else if (name === 'price_items') {
      const items = await priceItems(ctx.property.id, args?.items);
      const total = sumOf(items);
      (ctx.quotes ??= []).push({ items, total });
      result = { items: items.map((x) => `${x.qty} ${x.name}`), total_vnd: total };
    } else if (name === 'check_tables') {
      result = await checkTables(
        ctx.property.id,
        args.date,
        args.time,
        Number(args.party_size),
        args.area || undefined,
      );
      const held = await bookedThatDay(ctx.conversation_id, args.date);
      if (held) result = { ...result, notice: changeNotice(held.code) };
    } else if (name === 'book_table') {
      const { items, ...booking } = args || {},
        dishes = Array.isArray(items) && items.length ? await priceItems(ctx.property.id, items) : []; // món sai tên → báo lỗi trước khi giữ bàn
      const old = await sameBooking(ctx.conversation_id, booking);
      const held = old ? null : await bookedThatDay(ctx.conversation_id, booking.date);
      if (held) {
        await flagStaff(
          ctx.conversation_id,
          `Khách muốn đổi bàn ${held.code} sang ${booking.time} ngày ${booking.date}, ${booking.party_size} người.`,
        );
        result = { error: changeNotice(held.code) };
      } else if (!old && ctx.mustConfirm && !(await guestConfirmed(ctx.conversation_id))) {
        const free = await checkTables(
          ctx.property.id,
          booking.date,
          booking.time,
          Number(booking.party_size),
          booking.area || undefined,
        );
        result = free.available ? askConfirm : { error: 'Khung giờ này đã hết bàn phù hợp.' };
      } else if (!old && !(await conversationStillAiControlled(ctx))) {
        result = { error: 'Nhân viên vừa tiếp quản cuộc hội thoại; chưa giữ bàn.' };
      } else {
        result =
          old ||
          (await bookTable(ctx.property.id, {
            ...booking,
            conversation_id: ctx.conversation_id,
            source: 'ai_chat',
          }));
        if (dishes.length) {
          // Re-check before creating the separate preorder: a staff takeover may occur after booking.
          if (!(await conversationStillAiControlled(ctx))) {
            await flagStaff(
              ctx.conversation_id,
              'Bàn đã được giữ nhưng AI dừng tạo đơn món vì nhân viên vừa tiếp quản hội thoại.',
            );
            result = { ...result, preorder_not_created: true };
          } else {
            // món đặt trước → đơn ăn tại quán, hiện ở tab Món
            const order = {
              fulfillment: 'dine_in',
              items: dishes,
              guest_name: booking.guest_name,
              guest_phone: booking.guest_phone,
              date: booking.date,
              time: booking.time,
            };
            const saved =
              (await sameOrder(ctx.property.id, ctx.conversation_id, order)) ||
              (await createOrder(ctx.property.id, {
                ...order,
                conversation_id: ctx.conversation_id,
                source: 'ai_chat',
              }));
            result = {
              ...result,
              preorder: {
                code: saved.code,
                items: dishes.map((x) => ({ name: x.name, qty: x.qty })),
                total: saved.total,
              },
            };
          }
        }
      }
    } else if (name === 'quote_delivery') {
      const vague = vagueAddress(String(args.address || ''));
      const q = vague ? null : await quoteAddress(String(args.address || '')).catch(() => null);
      result = vague
        ? {
            error:
              'Địa chỉ chỉ có quận / phường, chưa tính được phí ship. KHÔNG báo phí ước lượng; xin khách số nhà + tên đường (hoặc tên toà nhà).',
          }
        : q && q.fee === null
          ? {
              address: args.address,
              matched_on_map: q.matched,
              out_of_zone: true,
              error:
                'Địa chỉ ngoài vùng giao của quán. KHÔNG báo phí ship; nói khách quán sẽ kiểm tra lại với chủ quán rồi báo.',
            }
          : q
            ? {
                address: args.address,
                matched_on_map: q.matched,
                km: q.km,
                delivery_fee: q.fee,
                ...(q.minutes ? { ride_minutes: q.minutes } : {}),
              }
            : {
                error:
                  'Không tính được phí ship tự động cho địa chỉ này — nói khách nhân viên sẽ báo phí ship.',
              };
      // Phí ship tính chung vào bill: đưa luôn tổng cho AI đọc, không để AI tự cộng.
      const items =
        result.delivery_fee != null && args.items?.length
          ? await priceItems(ctx.property.id, args.items).catch(() => null)
          : null;
      if (items) {
        const total = sumOf(items) + result.delivery_fee;
        (ctx.quotes ??= []).push({ items, total, ship: result.delivery_fee });
        result = { ...result, food_vnd: sumOf(items), total_with_ship_vnd: total };
      }
    } else if (
      name === 'create_order' &&
      ctx.mustConfirm &&
      !(await sameOrder(ctx.property.id, ctx.conversation_id, args)) &&
      (ask = await needConfirm(ctx, args, isAuto))
    )
      result = ask;
    else if (name === 'create_order' && args?.fulfillment === 'delivery' && !isAuto) {
      // Quy tắc chủ quán: giao hàng do nhân viên tự tìm địa chỉ và lên đơn — AI chỉ báo nhân viên, không tạo đơn
      const items = (Array.isArray(args.items) ? args.items : [])
        .map((x: any) => (x?.qty ?? 1) + ' ' + x?.name)
        .join(', ');
      await flagStaff(
        ctx.conversation_id,
        'Khách đặt giao tận nơi: ' +
          [items, args.address, args.guest_name, args.guest_phone].filter(Boolean).join(' · '),
      );
      result = {
        created: false,
        staff_notified: true,
        notice:
          'No order was created. Tell the guest briefly that staff will confirm the delivery order and send the VietQR bill (dishes + shipping fee) shortly. Do not state an order code, and no total unless quote_delivery returned it.',
      };
    } else if (name === 'create_order') {
      // AI không tự đặt nguồn đơn / phí
      const { delivery_fee: _f, delivery_km: _k, source: _s, ...safe } = args || {};
      result = await sameOrder(ctx.property.id, ctx.conversation_id, safe);
      const isDelivery = safe.fulfillment === 'delivery';
      const quote = isDelivery && !result ? await shipQuote(safe.address) : null;
      if (!result && isDelivery && vagueAddress(String(safe.address || '')))
        result = { error: 'Địa chỉ giao chưa đủ: xin khách số nhà và tên đường (hoặc tên toà nhà).' };
      else if (!result && quote?.fee === null) {
        await flagStaff(
          ctx.conversation_id,
          `Khách ở ngoài vùng giao (${safe.address}), ${quote.km ?? '?'} km.`,
        );
        result = {
          error: 'Địa chỉ ngoài vùng giao, chưa lên đơn. Nói khách quán kiểm tra lại với chủ quán rồi báo.',
        };
      }
      if (!result && !(await conversationStillAiControlled(ctx))) {
        result = { error: 'Nhân viên vừa tiếp quản cuộc hội thoại; chưa tạo đơn.' };
      }
      if (!result) {
        result = await createOrder(
          ctx.property.id,
          { ...safe, conversation_id: ctx.conversation_id, source: 'ai_chat' },
          quote ? { delivery_fee: quote.fee, delivery_km: quote.km } : {},
        );
        await flagStaff(
          ctx.conversation_id,
          `Đơn mới ${result.code}, ${isAuto ? 'AI tự lên và gửi bill QR' : 'cần gửi QR'}: ` +
            result.items.map((x: any) => x.qty + ' ' + x.name).join(', '),
        );
      }
    } else if (name === 'handoff_to_human' && args.reason === 'missing_info') {
      // Thiếu dữ liệu: ghi câu hỏi cho chủ nhà trả lời một lần; AI vẫn tiếp tục trực hội thoại (giống nhân viên dự phòng).
      const guest = (await lastMessageText(ctx.conversation_id, 'guest')) || String(args.summary || '');
      await recordOpenQuestion(ctx.property.id, ctx.conversation_id, guest, ownerTopicOf(guest));
      await flagStaff(ctx.conversation_id, 'AI chưa trả lời được: ' + String(guest).slice(0, 120));
      // Nhân viên thấy cờ "Cần nhân viên" để trả lời; AI vẫn nhắn khách một câu vui vẻ, không đoán
      result = {
        noted: true,
        notice:
          'Staff have been notified. Now tell the guest warmly, in one short sentence and in their language, that you are checking this with the shop and will reply soon. Name what they asked about (e.g. "Dạ quán có mở Tết không thì em hỏi lại quán rồi báo anh/chị ngay nha") and vary the wording; do not repeat the same sentence you used earlier. Do not guess the answer.',
      };
    } else if (name === 'handoff_to_human') {
      await setMode(ctx.conversation_id, 'human');
      await flagStaff(
        ctx.conversation_id,
        'Khách cần nhân viên: ' + String(args.summary || args.reason || '').slice(0, 120),
      );
      result = { mode: 'human', notice: 'Đã chuyển yêu cầu đến nhân viên.' };
    } else throw new Error('Unknown tool: ' + name);
    await logTool(ctx.conversation_id, JSON.stringify(result), name, { arguments: args, result });
    return result;
  } catch (error: any) {
    await logTool(ctx.conversation_id, error.message, name, { arguments: args, error: error.message });
    if (error instanceof FnbError) return { error: error.message }; // hết bàn, ngoài giờ, món không có… → AI đọc lỗi rồi báo khách chọn lại
    throw error;
  }
}
export async function executeTool(name: string, args: any, ctx: any) {
  if (['learn_shorthand', 'book_table', 'create_order', 'handoff_to_human'].includes(name)) {
    return withConversationLock(ctx?.conversation_id, () => executeToolUnlocked(name, args, ctx));
  }
  return executeToolUnlocked(name, args, ctx);
}

export function inferDates(text: string) {
  const iso = [...text.matchAll(/(20\d{2}-\d{2}-\d{2})/g)].map((x) => x[1]);
  if (iso.length >= 2) return { check_in: iso[0], check_out: iso[1] };
  const numeric = [
    ...text.matchAll(
      /(?:từ\s*)?(\d{1,2})[\/\-](\d{1,2})(?:\s*(?:đến|tới|->|–|-)\s*(\d{1,2})[\/\-]?(\d{1,2})?)?/gi,
    ),
  ];
  // "Hôm nay" theo giờ Việt Nam: máy chủ chạy UTC, từ 0h đến 7h sáng vẫn còn là hôm qua.
  const [year, month, day] = todayVN().split('-').map(Number);
  const now = new Date(year, month - 1, day);
  if (numeric.length) {
    const m = numeric[0];
    let month1 = Number(m[2]),
      month2 = Number(m[4] || m[2]),
      y1 = year,
      y2 = year;
    let ci = new Date(y1, month1 - 1, Number(m[1]));
    if (ci < new Date(now.getFullYear(), now.getMonth(), now.getDate())) ci.setFullYear(++y1);
    const nightsN =
      Number(
        (text
          .normalize('NFD')
          .replace(/\p{M}/gu, '')
          .toLowerCase()
          .match(/(\d+)\s*(?:dem|nights?)\b/) || [])[1],
      ) || 1;
    let co = m[3]
      ? new Date(y2, month2 - 1, Number(m[3]))
      : new Date(ci.getFullYear(), ci.getMonth(), ci.getDate() + Math.min(nightsN, 30));
    if (co <= ci) {
      if (Number(m[4]) === 0) co.setMonth(co.getMonth() + 1);
      else co.setFullYear(ci.getFullYear());
    }
    if (co <= ci) co.setFullYear(ci.getFullYear() + 1);
    /* 31/12 → 1/1: trả phòng sang năm sau */ return { check_in: date(ci), check_out: date(co) };
  }
  const lower = text.toLowerCase(),
    f = text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();
  let target: Date | undefined;
  const plus = (n: number) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    d.setDate(d.getDate() + n);
    return d;
  };
  // Ngày tương đối: hôm nay/tối nay, mai, ngày kia/mốt, cuối tuần, thứ 2–CN (và tiếng Anh).
  if (/\b(hom nay|toi nay|dem nay|tonight|today)\b/.test(f)) target = plus(0);
  else if (
    /\b(ngay mai|toi mai|dem mai|sang mai|chieu mai|tomorrow)\b|^\s*mai\s+(con|co|minh|em|dat|o|di|nhan|toi)\b/.test(
      f,
    )
  )
    target = plus(1);
  else if (/\b(ngay kia|ngay mot|toi mot|day after tomorrow)\b/.test(f)) target = plus(2);
  else if (/cuoi tuan|this weekend|weekend/.test(f)) {
    target = new Date(now);
    target.setDate(now.getDate() + ((6 - now.getDay() + 7) % 7 || 7));
  } else {
    const weekday = lower.match(/thứ\s*([2-7])|chủ nhật/);
    if (weekday) {
      const weekdayNo = Number(weekday[1]);
      const n = weekday[0].includes('chủ') ? 0 : weekdayNo === 7 ? 6 : weekdayNo - 1;
      target = new Date(now);
      target.setDate(now.getDate() + ((n - now.getDay() + 7) % 7 || 7));
    }
  }
  const nights = Number((f.match(/(\d+)\s*(?:dem|nights?)\b/) || [])[1]) || 1;
  if (target) {
    const end = new Date(target);
    end.setDate(end.getDate() + Math.min(nights, 30));
    return { check_in: date(target), check_out: date(end) };
  }
  return undefined;
}
function date(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
// Dự phòng khi không có khoá AI / AI lỗi: trả lời theo quy tắc đơn giản (không tự lên đơn).
// Quy tắc chủ quán: AI chỉ lo chuyện của quán (món, thực đơn, đặt bàn, lên món, giao hàng, thanh toán, địa chỉ / giờ mở cửa).
// Câu rõ ràng ngoài lề (thời tiết, tình cảm, bài tập, lập trình, tin tức, tiền ảo…) mà không nhắc gì tới quán → xin phép không trả lời,
// trả lời ngay không cần hỏi AI. Câu có nhắc tới quán ("trời mưa có giao không") vẫn trả lời bình thường.
const OFF_TOPIC =
  /thoi tiet|troi (mua|nang|lanh|nong)|(buon|chan|met|co don|stress) (qua|ghe|that)|nguoi yeu|co ny|yeu (em|anh|toi|minh)|lay (chong|vo)|hen ho|giai (giup|bai|toan|phuong trinh)|bai tap|lam (toan|bai)|phuong trinh|lap trinh|viet code|\bcode\b|javascript|python|tin tuc|thoi su|chinh tri|bau cu|bong da|ty so|chung khoan|co phieu|bitcoin|crypto|tien ao|gia vang|xo so|ke chuyen|truyen cuoi|hat (mot |1 )?bai|lam tho|viet (bai|van|tho|email|thu|essay)|dich (giup|sang|cau|doan)|\btranslate\b|weather|girlfriend|boyfriend|homework|\bstocks?\b|football|tell me a joke|write (me )?(a |an )?(poem|essay|code|email|story)|benh gi|uong thuoc|bac si|phap luat|luat su|chatgpt|\bgame\b|tro choi|du lich o dau|\bphim\b|ca si|horoscope|tu vi|cung hoang dao/;
const SHOP_WORDS =
  /\b(mon|thuc don|menu|bao nhieu tien|dat|(dat|giu|con) ban|giao|ship|quan|shop|an|uong|com|pho|bun|mi|ca phe|cafe|tra (sua|dao|da|chanh)|nuoc|sinh to|banh|don|order|dia chi|gio mo|mo cua|dong cua|thanh toan|chuyen khoan|food|drink|table|delivery|book|eat|price|pay|paid|bill|reserve|reservation|takeaway|restaurant|coffee|dish|meal|lunch|dinner|breakfast|open|close)\b/;
export const offTopic = (text: string) => {
  if (/tự tử|tự sát|tự hại|không muốn sống/iu.test(text)) return false; // để AI trả lời theo mục an toàn trong AI-HOC.md
  const f = expandShort(text);
  return OFF_TOPIC.test(f) && !SHOP_WORDS.test(f);
};
export const DECLINE: Record<string, string> = {
  vi: 'Dạ em xin lỗi, em chỉ hỗ trợ được về món ăn, đặt món, giao hàng và đặt bàn của quán thôi ạ. Mình cần em giúp gì về quán không ạ?',
  en: 'Sorry, I can only help with our menu, table bookings, food orders and delivery. Is there anything about the restaurant I can help you with?',
  ko: '죄송하지만 저는 메뉴, 테이블 예약, 음식 주문과 배달만 도와드릴 수 있어요. 가게에 관해 도와드릴 일이 있을까요?',
  zh: '抱歉，我只能帮您处理菜单、订座、点餐和外送相关的问题。请问有什么关于本店的需要帮忙吗？',
  ja: '申し訳ありませんが、メニュー・席の予約・ご注文・配達についてのみお手伝いできます。お店について何かお困りですか？',
};
const DECLINE_MORE: Record<string, string[]> = {
  vi: [
    'Dạ em xin lỗi mình, câu này em không trả lời được ạ. Mình muốn xem thực đơn, đặt món hay đặt bàn thì em hỗ trợ liền nha.',
    'Dạ em xin lỗi, chuyện này nằm ngoài phần việc của quán nên em không giúp được ạ. Mình có cần đặt món hay giữ bàn không ạ?',
  ],
  en: [
    "Sorry, that's outside what I can help with here. I'm happy to help with the menu, an order, delivery or a table booking.",
    "Sorry, I can't help with that one. If you'd like to see the menu, order or book a table, just let me know.",
  ],
};
const declined = new Map<string, number>();
// câu từ chối (luôn xin lỗi); cùng một khách hỏi lạc đề nhiều lần → lần lượt đổi câu
export function decline(lang: string, conversationId?: string) {
  const all = [
    DECLINE[lang] || DECLINE.en,
    ...(DECLINE_MORE[lang] || (DECLINE[lang] ? [] : DECLINE_MORE.en!)),
  ];
  if (!conversationId) return all[0]!;
  const n = declined.get(conversationId) ?? -1;
  declined.set(conversationId, n + 1);
  if (declined.size > 5000) declined.delete(declined.keys().next().value!);
  return all[(n + 1) % all.length]!;
}
export async function mockAgent(message: string, ctx: any) {
  if (ctx?.property?.id) await loadLearned(ctx.property.id).catch(() => {}); // chữ viết tắt quán đã học
  const f = expandShort(message); // hiểu cả khi khách viết tắt / không dấu / gõ dư chữ ("ko dc", "bn tien", "okkk")
  const lang = ctx?.conversation_id ? await guestLanguage(ctx.conversation_id) : detectGuestLanguage(message);
  const done = async (content: string, action: any = { type: 'NONE' }) => {
    if (lang === 'vi') {
      const { loadHistory } = await import('./knowledge.js');
      const said = ctx?.conversation_id
        ? (await loadHistory(ctx.conversation_id))
            .filter((t: any) => t.role === 'guest')
            .map((t: any) => t.content)
        : [message];
      const t = genderSaid(said) || selfTitle(said); // biết giới tính → anh / chị; chưa biết → "mình"
      content = t
        ? content.replace(/Anh\/chị/g, t[0]!.toUpperCase() + t.slice(1)).replace(/anh\/chị/g, t)
        : content
            .replace(/em chào anh\/chị ạ/g, 'em chào ạ')
            .replace(/Anh\/chị/g, 'Mình')
            .replace(/anh\/chị/g, 'mình');
    }
    if (
      lang !== 'vi' &&
      (process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY)
    ) {
      try {
        content = (await translateToLanguage(content, lang)) || content;
      } catch {}
    }
    return { content, action, handled: true };
  };
  // xin giảm giá, kể cả "giảm 20%", "10% được không", "bớt 20k", "bớt giá"
  if (
    /giam gia|uu dai|khuyen mai|discount|promotion|\bdeal\b|\bgiam\s*\d+\s*(%|k\b|nghin|ngan)|\d+\s*%\s*(duoc|dc|khong|ko|nha|nhe|di)|\bbot\s*(gia|tien|cho|chut|\d)/.test(
      f,
    ) ||
    /할인/.test(message)
  )
    return {
      content: NO_DISCOUNT[lang] || NO_DISCOUNT.en,
      action: { type: 'NONE' },
      handled: true,
    };
  if (
    /(nguoi that|nguoi hay|bot|robot|\bai\b|may) (hay|ha|a|khong|ko|vay|z)\b.*(bot|robot|\bai\b|may|nguoi)|\bla (bot|robot|ai|may tra loi|tu dong)\b|are you (a )?(bot|robot|human|real|ai)/.test(
      f,
    )
  )
    return done(
      `Dạ em là ${BOT_NAME}, trợ lý trả lời tự động của quán ạ. Anh/chị cần nhân viên nhắn trực tiếp thì em chuyển ngay nha.`,
    );
  if (
    /(gap|noi chuyen voi|goi|can|chuyen|cho gap|ket noi)\s+(voi\s+)?(nhan vien|le tan|nguoi that|quan ly|chu quan)|khieu nai|talk to (a |the )?(human|person|staff|someone|manager)|real person|complain/.test(
      f,
    )
  ) {
    await executeTool('handoff_to_human', { reason: 'guest_requested', summary: message }, ctx);
    return done(
      'Dạ em đã báo nhân viên quán rồi ạ. Anh/chị chờ một chút, nhân viên sẽ nhắn trực tiếp ngay nhé.',
      { type: 'HANDOFF' },
    );
  }
  if (offTopic(message))
    return { content: await declineFor(lang, ctx, message), action: { type: 'NONE' }, handled: true };
  const tell = async (reason: string, reply: string) => {
    await flagStaff(ctx?.conversation_id, reason + ': ' + message.slice(0, 120));
    const said = await done(reply);
    // AI dịch cũng đang bận: khách nước ngoài nhận câu tiếng Anh, không nhận câu tiếng Việt
    if (lang !== 'vi' && said.content === reply)
      said.content = "Thanks for your message! I'm checking with our staff and we'll reply to you shortly.";
    return said;
  };
  // chào / cảm ơn / xác nhận ngắn: đáp lại tự nhiên, không đọc thực đơn
  if (
    /^\s*(xin chao|chao|hi|hello|alo|hey|ad oi|shop oi|quan oi|em oi|ban oi)(\s+(a|ah|oi|nha|nhe|shop|quan|ad|em|ban|minh|moi nguoi|buoi (sang|trua|toi)))*\s*[!.,?]*\s*$/.test(
      f,
    ) &&
    f.length < 30
  )
    return done('Dạ em chào anh/chị ạ. Anh/chị cần xem thực đơn, đặt món hay giữ bàn ạ?');
  if (/\b(cam on|thank|thanks|tks|cmon)\b/.test(f) && f.length < 40)
    return done('Dạ không có gì ạ, cần gì anh/chị cứ nhắn em nha 😊');
  if (/^\s*(ok|oke|okay|vang|da|u|uh|duoc|dong y|chot|yes)[\s!.a-z]*$/.test(f) && f.length < 20)
    return tell('Khách đồng ý / xác nhận', 'Dạ vâng ạ, nhân viên quán sẽ xác nhận lại với anh/chị ngay.');
  const hasTimeOrPeople =
    /\b\d{1,2}\s*(h|gio|g)\b|\d{1,2}:\d{2}|\b\d{1,2}\s*(nguoi|khach)\b|toi nay|trua nay|ngay mai|\bmai\b|thu [2-7]|chu nhat|\d{1,2}\/\d{1,2}/.test(
      f,
    );
  // Chế độ AI tự làm mà không có AI: máy tự hỏi phần còn thiếu rồi đọc lại, không đẩy cho nhân viên.
  const isAuto =
    !!ctx?.conversation_id && !!ctx.property?.id && !(await aiRulesFor(ctx.property.id)).manual_integrate;
  const lastAsked = isAuto ? await lastMessageText(ctx.conversation_id, 'ai') : '';
  const next = async () => {
    const step = isAuto ? await askNext(ctx.property, ctx.conversation_id, ctx) : null;
    return step && done(step.content, step.action);
  };
  const isTableTalk = /dat ban|giu ban|book (a )?table|reservation|con ban|bao nhieu nguoi|may nguoi/.test(f);
  if (isAuto && (isTableTalk || /giữ bàn|đặt bàn/.test(lastAsked))) {
    const step = await next();
    if (step) return step;
  }
  if (isTableTalk)
    return hasTimeOrPeople
      ? tell(
          'Khách muốn đặt bàn',
          'Dạ em ghi nhận rồi ạ. Nhân viên quán sẽ kiểm tra bàn và xác nhận với anh/chị ngay.',
        )
      : done('Dạ anh/chị cho em xin ngày, giờ đến và số người để em giữ bàn ạ.');
  // Hỏi phí ship → trả lời cách tính theo km (không gửi cả thực đơn), xin địa chỉ để nhân viên báo phí chính xác.
  if (
    /(phi|tien) (ship|giao|van chuyen)|ship.*(bao nhieu|bn|nhieu tien|het)|giao.*(bao nhieu|bn) tien|shipping (fee|cost)|delivery fee/.test(
      f,
    )
  )
    return done(`Dạ ${shipRuleText()} ạ. Anh/chị gửi em địa chỉ giao, em báo phí ship chính xác nha.`);
  // Đặt món, hỏi lần lượt (đọc cả đoạn chat): món → mang về hay giao tận nơi → (giao) địa chỉ → báo nhân viên lên đơn.
  // Không tự lên đơn; món + địa chỉ được điền vào panel khi lễ tân bấm "✦ Tích hợp".
  const { loadHistory } = await import('./knowledge.js'),
    history = ctx?.conversation_id
      ? await loadHistory(ctx.conversation_id)
      : [{ role: 'guest', content: message }];
  const lastAi = String(
    [...history].reverse().find((t) => t.role === 'ai' || t.role === 'staff')?.content || '',
  );
  const { ASK_DIET, dietNo, dietYes, dietNotes } = await import('./extract.js');
  // vừa hỏi dị ứng / lưu ý: "có" → hỏi là gì; "không" hoặc nói chi tiết → chốt món tiếp
  const askedDiet = ASK_DIET.test(lastAi);
  if (askedDiet && dietYes(message))
    return done('Dạ anh/chị bị dị ứng hay cần lưu ý gì ạ? Anh/chị nhắn giúp em để em ghi chú cho bếp nha.');
  const noted = askedDiet && !dietNo(message) && !findPhone(message); // khách vừa nói lưu ý (không phải đưa tên, SĐT) → báo đã ghi chú
  const ack = (t: string) =>
    noted ? t.replace(/^Dạ (.)/, (_, first) => 'Dạ em ghi chú cho bếp rồi ạ. ' + first.toUpperCase()) : t;
  // câu hỏi kể cả khi không có dấu "?": "sinh tố bơ có ngọt không", "còn không", "sao", "thế nào"
  const isQuestion = /[?]\s*$/.test(message) || /\b(khong|ko|k|hong|hok|chua|sao|the nao|ntn)\s*$/.test(f);
  const ordering =
    askedDiet ||
    (/mang về hay giao tận nơi|địa chỉ giao hàng|muốn đặt món nào|để em lên đơn|đọc lại đơn/.test(lastAi) &&
      !isQuestion);
  const menu = ctx?.property?.id ? await getMenu(ctx.property.id) : [];
  const asksInfo =
    /thuc don|menu|mon gi|co mon|bao nhieu tien|gia (mon|bao nhieu|ca)|dia chi (cua )?quan|quan (o|nam o) dau/.test(
      f,
    );
  if (!askedDiet && /\bchay\b|vegan|vegetarian|\bcay\b|di ung|allerg|dau phong|hai san|gluten/.test(f))
    return tell(
      'Khách hỏi thành phần / món chay / dị ứng',
      'Dạ phần này em hỏi lại bếp cho chắc rồi báo anh/chị ngay ạ.',
    );
  const priced = menuMatches(f, menu);
  if (
    priced.length &&
    /bao nhieu|\bbn\b|\bgia\b|nhieu tien|het nhieu|how much|price/.test(f) &&
    !/\b\d+\s*(phan|ly|to|dia|suat|cai|chai|coc)\b/.test(f)
  )
    return done(
      'Dạ ' +
        priced.map((m: any) => `${m.name} ${Number(m.price).toLocaleString('vi-VN')}đ`).join(', ') +
        ' ạ. Anh/chị dùng mấy phần để em ghi nha.',
    );
  const namesDish = !isQuestion && orderDraftFromText(message, menu, expandShort).items.length > 0; // "cho mình 2 phở bò tái" (không phải câu hỏi)
  if (
    ordering ||
    (!asksInfo &&
      (/dat mon|goi mon|mang ve|giao|ship|dia chi|\b0\d{8,10}\b|\+\d{9,12}/.test(f) ||
        /\b\d+\s*(phan|ly|to|dia|suat|cai|chai|coc)\b/.test(f) ||
        namesDish))
  ) {
    const guestText = history
      .filter((t) => t.role === 'guest')
      .map((t) => t.content)
      .join('\n');
    const items = orderDraftFromText(guestText, menu, expandShort).items;
    const way = wantedFulfillment(guestText);
    if (!items.length)
      return done('Dạ anh/chị muốn đặt món nào ạ? Anh/chị nhắn tên món và số lượng giúp em nhé.');
    const list = items.map((x) => x.qty + ' ' + x.name).join(', ');
    // khách gọi món: hỏi dị ứng / lưu ý một lần trước khi chốt (khách đã tự nói lưu ý thì thôi).
    // Nhân viên bấm Tích hợp sẽ đưa câu khách trả lời vào ô Ghi chú & lưu ý.
    const askedBefore = history.some(
      (t) => (t.role === 'ai' || t.role === 'staff') && ASK_DIET.test(t.content),
    );
    if (!askedBefore && !dietNotes(history))
      return done(
        `Dạ em ghi nhận ${list} ạ. Anh/chị có bị dị ứng hay cần lưu ý gì cho món không ạ, như ít cay, không hành?`,
      );
    if (!way) return done(ack('Dạ anh/chị muốn mang về hay giao tận nơi ạ?'));
    if (way === 'delivery') {
      const { findAddress } = await import('../inbox/index.js');
      if (!findAddress(history)) return done(ack('Dạ anh/chị cho em xin địa chỉ giao hàng ạ.'));
    }
    const step = await next();
    if (step) return noted ? { ...step, content: ack(step.content) } : step;
    return tell(
      'Khách muốn đặt món',
      ack('Dạ em ghi nhận rồi ạ. Nhân viên quán sẽ xác nhận đơn và báo tổng tiền cho anh/chị ngay.'),
    );
  }
  if (/thuc don|menu|mon gi|co mon|\bgia\b|bao nhieu tien|order/.test(f) && ctx?.property?.id) {
    // \bgia\b: chữ "giá", không bắt nhầm "giảm" / "giao"
    const menu = await getMenu(ctx.property.id);
    const groups: Record<string, string[]> = {};
    for (const m of menu)
      (groups[m.category] ||= []).push(`${m.name}: ${Number(m.price).toLocaleString('vi-VN')}đ`);
    const list = Object.entries(groups)
      .map(([c, xs]) => `${c}\n- ${xs.join('\n- ')}`)
      .join('\n');
    return done(
      `Dạ thực đơn của quán đây ạ:\n${list}\n\nAnh/chị muốn dùng món nào, tự đến lấy hay để quán giao tận nơi ạ?`,
      { type: 'MENU', data: menu },
    );
  }
  const shop = ctx?.property || {},
    hhmm = (v: any) => String(v || '').slice(0, 5);
  if (
    /(may|bao nhieu) gio|gio mo|mo cua|dong cua|opening|open(ing)? hours|what time/.test(f) &&
    shop.open_time
  )
    return done(`Dạ quán mở cửa từ ${hhmm(shop.open_time)} đến ${hhmm(shop.close_time)} mỗi ngày ạ.`);
  if (/dia chi (cua )?quan|quan (o|nam o) dau|o dau vay|where are you|address/.test(f) && shop.address)
    return done(`Dạ quán ở ${shop.address} ạ.`);
  // Câu hỏi chưa có dữ liệu: dùng câu chủ quán đã trả lời (cùng chủ đề), chưa có thì ghi lại để chủ quán trả lời — không bịa.
  const topic = ownerTopicOf(message);
  if (topic !== 'khac' || /\?|\b(khong|ko|k|hong)\s*(a|em|vay|ha|nhi)?\s*$/.test(f)) {
    const known = topic !== 'khac' ? await ownerAnswer(shop.id, topic) : null;
    if (known) return done(known);
    await recordOpenQuestion(shop.id, ctx?.conversation_id, message, topic);
    return tell('AI chưa trả lời được', 'Dạ câu này để em hỏi lại quán cho chắc rồi báo anh/chị ngay ạ.');
  }
  // không hiểu ý khách → không trả lời lạc đề, báo nhân viên
  return tell(
    'AI chưa trả lời được',
    'Dạ em nhận được tin của anh/chị rồi ạ, em nhờ nhân viên quán xem và trả lời ngay nha.',
  );
}
// Thông tin quán đã kiểm chứng đưa vào lời dặn AI — AI chỉ được nói đúng các thông tin này (trước đây thiếu nên AI từng bịa địa chỉ).
// Luật riêng của chủ quán cho AI (trang Cài đặt quán). Công cụ nào chủ quán tắt thì AI không được gọi.
const TOOLS_BY_RULE: Record<'take_orders' | 'book_tables' | 'quote_delivery', string[]> = {
  take_orders: ['create_order'],
  book_tables: ['check_tables', 'book_table'],
  quote_delivery: ['quote_delivery'],
};
export async function aiRulesFor(propertyId: string): Promise<AiRules> {
  const shop = await getShop(propertyId).catch(() => null);
  return normalizeAiRules(shop?.ai_rules);
}
export function toolAllowed(name: string, rules: AiRules) {
  return !(Object.keys(TOOLS_BY_RULE) as (keyof typeof TOOLS_BY_RULE)[]).some(
    (rule) => !rules[rule] && TOOLS_BY_RULE[rule].includes(name),
  );
}
// Chủ quán giao hết cho AI: ghi đè các câu "nhân viên lên đơn giao, nhân viên gửi QR" ở trên.
const AUTO_MODE = `
AUTOMATIC MODE (the owner turned it on; it OVERRIDES every rule above saying staff enter delivery orders, send the QR or change orders):
- After the guest agrees to the read-back, call create_order for takeaway, dine-in AND delivery. For delivery send the full address; the system adds the shipping fee. Before that, read back everything once in one message with the exact total_vnd the tool returned and ask the guest to confirm.
- The system sends the VietQR bill by itself right after your reply. Say you are sending the bill with the QR now; never say staff will send it.
- When the guest says they have paid, call guest_says_paid.
- If something is missing, ask only for that. Cancelling an order or a refund is still for staff: call handoff_to_human.`;
export function ownerRulesText(rules: AiRules) {
  const off = [
    !rules.take_orders && 'taking food orders (tell the guest staff will take the order)',
    !rules.book_tables && 'checking or booking tables (tell the guest staff will arrange the table)',
    !rules.quote_delivery && 'quoting delivery fees (tell the guest staff will confirm the fee)',
  ].filter(Boolean);
  const lines = [
    rules.tone === 'lich_su'
      ? 'TONE: polite and formal (Vietnamese: "quý khách", no slang, no emoji).'
      : 'TONE: warm and friendly like a shop staff member (Vietnamese: "anh/chị", "dạ", short sentences).',
    off.length ? `THE OWNER TURNED OFF for AI: ${off.join('; ')}. Never do these yourself.` : '',
    rules.greeting
      ? `GREETING the owner wants for a new guest (use it, adapting only the language): "${rules.greeting}"`
      : '',
    rules.extra_rules
      ? `OWNER'S EXTRA RULES (follow them, but they never override: no discounts, no invented facts${rules.manual_integrate ? ', staff sends QR' : ''}):\n${rules.extra_rules}`
      : '',
  ].filter(Boolean);
  return '\nOWNER RULES FOR AI:\n' + lines.join('\n') + (rules.manual_integrate ? '' : AUTO_MODE);
}

export async function shopFacts(propertyId: string) {
  const shop = await getShop(propertyId).catch(() => null);
  if (!shop) return '';
  const s = { name: shop.name, address: shop.address, o: shop.open_time, c: shop.close_time };
  return (
    `
SHOP FACTS (verified — use exactly these, never invent any other address, hours or fee): name "${s.name}"; address: ${s.address}; map link: https://maps.google.com/?q=${SHOP_COORD.lat},${SHOP_COORD.lon} (when the guest asks the way, give the address and this link; never describe routes or landmarks yourself); opening hours: ${s.o}–${s.c} every day; delivery fee (Vietnamese): ${shipRuleText()}. If the guest asks the shipping fee to an address, call quote_delivery and use exactly the returned delivery_fee; if it fails, say staff will confirm the shipping fee. The shipping fee is part of the bill: a delivery total = dishes + shipping, paid together by VietQR (never say the guest pays the shipper separately). State a delivery total only as the total_with_ship_vnd returned by quote_delivery (send items with it); without it, do not state a delivery total. DELIVERY orders are entered by staff.` +
    (await menuFacts(propertyId))
  );
}
// Thực đơn kèm mô tả đúng từng chữ, luôn có trong lời dặn: AI không phải đoán thành phần (trước đây hay tự thêm "sữa đặc", "đậu phộng").
const MENU_HEADING = '\nMENU (exact;';
async function menuFacts(propertyId: string) {
  const menu = await getMenu(propertyId).catch(() => []);
  if (!menu.length) return '';
  return (
    MENU_HEADING +
    ' a dish\'s ingredients are ONLY the words after ":" — nothing else is known; "(no description)" means its ingredients are unknown):\n' +
    menu
      .map(
        (m: any) =>
          `- [${m.category}] ${m.name} — ${Number(m.price).toLocaleString('vi-VN')}đ: ${String(m.description || '').trim() || '(no description)'}`,
      )
      .join('\n')
  );
}
// ChatGPT vừa lỗi (hết tiền, quá tải, treo) thì nghỉ 1 phút, để khách sau không phải chờ nó lỗi thêm lần nữa.
const CHATGPT_REST_MS = 60_000;
let chatGptRestUntil = 0;
export async function providerAgent(message: string, ctx: any) {
  ctx.mustConfirm = true;
  if (offTopic(message)) {
    const lang = ctx.conversation_id
      ? await guestLanguage(ctx.conversation_id)
      : detectGuestLanguage(message);
    return { content: await declineFor(lang, ctx, message), action: { type: 'NONE' } };
  }
  let inputTokens = 0;
  let outputTokens = 0;
  let usedModel = process.env.LLM_MODEL || 'provider-default';
  let provider = process.env.ANTHROPIC_API_KEY
    ? 'anthropic'
    : process.env.OPENAI_API_KEY
      ? 'openai'
      : 'gemini';
  const finish = async (reply: any) => {
    const result = {
      ...reply,
      content: await withoutSafeClaim(await withRightTotal(reply.content, ctx), message, ctx),
    };
    if (ctx.property?.id && ctx.usageKey) {
      await recordAiUsage({
        propertyId: ctx.property.id,
        idempotencyKey: ctx.usageKey,
        provider,
        model: usedModel,
        inputTokens,
        outputTokens,
        conversationId: ctx.conversation_id || null,
        messageId: ctx.messageId || null,
        status: 'settled',
        metadata: { provider_calls: ctx.providerCalls || 1, metering: 'provider_usage_metadata' },
      }).catch((error) => console.error('AI usage ledger write failed', error));
    }
    return result;
  };
  const rules = await aiRulesFor(ctx.property.id);
  const facts = await shopFacts(ctx.property.id);
  // Thực đơn đã có sẵn trong lời dặn: bỏ get_menu để AI không tốn thêm một lượt hỏi (chậm gấp đôi) mà chẳng biết thêm gì.
  const hasMenu = facts.includes(MENU_HEADING);
  const allowedTools = toolDefs.filter(
    (t) => toolAllowed(t.name, rules) && !(hasMenu && t.name === 'get_menu'),
  );
  const defs = allowedTools.map(({ name, description, input_schema }) => ({
    name,
    description,
    parameters: input_schema,
  }));
  const stopBeforeToolLimit = async () => {
    // Keep one final model round available for a user-facing answer. If the model still
    // requests tools on that final round, do not execute a late side effect and then fall
    // back to text that may not describe the actual booking/order state.
    await flagStaff(
      ctx.conversation_id,
      'AI đã đạt giới hạn vòng xử lý công cụ. Nhân viên vui lòng kiểm tra yêu cầu còn lại trước khi xác nhận với khách.',
    );
    return finish({
      content: 'Dạ em cần kiểm tra thêm để tránh xác nhận nhầm. Nhân viên sẽ hỗ trợ anh/chị ngay ạ.',
      action: ctx.actionFromTools,
    });
  };
  // Câu chủ nhà đã trả lời: cùng chủ đề, hoặc có từ khoá (≥4 ký tự) trùng với câu khách.
  const words = (message.match(/[\p{L}\p{N}]{4,}/gu) || []).slice(0, 5).map((w: string) => '%' + w + '%');
  const kb = (
    await query<any>(
      'select content from svc_ai.kb_chunks where property_id=$1 and (source=$2 or content ilike any($3::text[])) order by id desc limit 5',
      [ctx.property.id, 'owner_answer:' + ownerTopicOf(message), words],
    )
  ).rows;
  const language = ctx.conversation_id ? await guestLanguage(ctx.conversation_id) : 'vi';
  // Kho tri thức viết theo thực đơn của quán này (như app Dify), quán khác không dùng.
  await loadLearned(ctx.property.id).catch(() => {}); // hiểu chữ viết tắt quán đã dạy trước khi chọn mục
  const samples = ctx.property.slug === DIFY_SHOP ? samplesFor(message) : [];
  const prompt =
    systemPrompt(ctx.property) +
    facts +
    ownerRulesText(rules) +
    `\nPreserve all property rules and use only verified facts.` +
    (kb.length
      ? '\nAnswers the shop staff/owner gave to earlier guest questions — reuse these facts and the way staff replied, only when relevant; do not infer beyond them:\n' +
        kb.map((x: any) => x.content).join('\n')
      : '') +
    (samples.length
      ? '\nF&B staff handbook, entries close to this message. Learn how to handle the situation and the tone; do not copy word by word. The rules, MENU, shop info, staff answers and tool results always win: use the tools to check tables, orders and fees, and call handoff_to_human whenever you say staff will check or contact the guest:\n' +
        samples.map((sample) => '- ' + sample.text.replace(/\n+/g, ': ')).join('\n')
      : '') +
    // để cuối lời dặn: ví dụ tiếng Việt nhiều nên AI hay đáp tiếng Việt với khách nước ngoài
    (language === 'vi'
      ? "\nLANGUAGE: reply in Vietnamese, unless the guest's latest message is clearly in another language."
      : `\nLANGUAGE: this guest writes in ${({ en: 'English', ko: 'Korean', zh: 'Chinese', ja: 'Japanese' } as any)[language]}. Write the WHOLE reply in that language, no Vietnamese words at all (no "Dạ", "ạ", "anh/chị"). The Vietnamese examples only show the tone. Answer exactly what was asked in the first sentence, at most 2 short sentences, only about this shop.`);
  const askOpenAi = async (client: any, options: Record<string, unknown>) => {
    let msgs: any[] = [{ role: 'system', content: prompt }, ...(await chatHistory(ctx, message))];
    for (let i = 0; i < MAX_PROVIDER_ROUNDS_PER_REPLY; i++) {
      const r: any = await client.chat.completions.create({
        ...options,
        messages: msgs,
        tools: defs.map((t) => ({
          type: 'function',
          function: { name: t.name, description: t.description, parameters: t.parameters },
        })) as any,
      });
      inputTokens += Number(r.usage?.prompt_tokens || 0);
      outputTokens += Number(r.usage?.completion_tokens || 0);
      usedModel = r.model || usedModel;
      ctx.providerCalls = (ctx.providerCalls || 0) + 1;
      const m = r.choices[0].message;
      const calls = (m.tool_calls || []) as any[];
      if (!calls.length) return finish({ content: m.content || '', action: ctx.actionFromTools });
      if (i === MAX_PROVIDER_ROUNDS_PER_REPLY - 1) return stopBeforeToolLimit();
      msgs.push(m as any);
      for (const call of calls) {
        const result = await executeTool(call.function.name, JSON.parse(call.function.arguments), ctx);
        noteAction(ctx, call.function.name, result);
        msgs.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result) });
      }
    }
    throw new Error('Agent reached tool call limit');
  };
  // Câu hỏi, tư vấn: app Dify trả lời; Dify lỗi / hết lượt thì đi tiếp xuống ChatGPT, Gemini như thường.
  if (difyReady(ctx.property)) {
    const turns = (await chatHistory(ctx, message)).slice(0, -1);
    if (difyCanAnswer(message, turns)) {
      const mainProvider = provider;
      try {
        const reply = await askDify(message, turns, ctx.conversation_id || 'web');
        provider = 'dify';
        usedModel = 'dify-chatos-ai-assistant';
        inputTokens = reply.inputTokens;
        outputTokens = reply.outputTokens;
        ctx.providerCalls = 1;
        aiHealth.last_ok = new Date().toISOString();
        return await finish({ content: reply.content, action: { type: 'NONE' } });
      } catch (error: any) {
        difyRest();
        provider = mainProvider;
        aiHealth.dify_error = aiHealth.last_error = {
          at: new Date().toISOString(),
          status: ['dify', error?.status ?? 'other', errorReason(error)].filter(Boolean).join(' '),
        };
        console.error(
          'Dify lỗi, chuyển sang bot của web',
          error?.status ?? '',
          error?.code ?? '',
          error?.message,
        );
      }
    }
  }
  // ChatGPT trả lời khách trước (khoá riêng CHATGPT_API_KEY, chỉ dùng cho việc này); lỗi thì đi tiếp xuống Gemini bên dưới.
  if (process.env.CHATGPT_API_KEY && Date.now() >= chatGptRestUntil) {
    const mainProvider = provider;
    provider = 'openai';
    try {
      const { default: OpenAI } = await import('openai');
      const client = new OpenAI({
        apiKey: process.env.CHATGPT_API_KEY,
        baseURL: 'https://api.openai.com/v1', // không theo OPENAI_BASE_URL (có thể đang trỏ chỗ khác)
        timeout: 12_000,
        maxRetries: 0,
      });
      const model = process.env.CHATGPT_MODEL || 'gpt-6-luna';
      const reply = await askOpenAi(client, {
        model,
        max_completion_tokens: 900,
        // GPT-5/6 chỉ gọi được công cụ ở API này khi tắt suy nghĩ sâu; mẫu cũ hơn không nhận tham số này
        ...(/^gpt-[56]/.test(model) ? { reasoning_effort: 'none' } : {}),
      });
      if (!String(reply.content || '').trim()) throw new Error('ChatGPT trả lời rỗng');
      aiHealth.last_ok = new Date().toISOString();
      return reply;
    } catch (error: any) {
      chatGptRestUntil = Date.now() + CHATGPT_REST_MS;
      aiHealth.last_error = {
        at: new Date().toISOString(),
        // kèm lý do: 429 có thể là hết tiền (insufficient_quota) hoặc nhắn quá dày (rate_limit_exceeded)
        status: ['chatgpt', error?.status ?? 'other', errorReason(error)].filter(Boolean).join(' '),
      };
      console.error('ChatGPT lỗi, chuyển sang AI dự phòng', error?.status ?? '', error?.message);
      // đơn / bàn đã ghi trước khi lỗi: xác nhận theo kết quả đó, không để AI dự phòng làm lại lần nữa
      const committed = await committedReply(ctx);
      if (committed) return finish(committed);
      ctx.actionFromTools = null;
      provider = mainProvider;
    }
  }
  if (process.env.ANTHROPIC_API_KEY) {
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 30_000, maxRetries: 0 });
    let msgs: any[] = await chatHistory(ctx, message);
    for (let i = 0; i < MAX_PROVIDER_ROUNDS_PER_REPLY; i++) {
      const r = await client.messages.create({
        model: process.env.LLM_MODEL || 'claude-haiku-5-5',
        max_tokens: 900,
        system: prompt,
        messages: msgs,
        tools: allowedTools as any,
      });
      inputTokens += Number(r.usage?.input_tokens || 0);
      outputTokens += Number(r.usage?.output_tokens || 0);
      usedModel = r.model || usedModel;
      ctx.providerCalls = (ctx.providerCalls || 0) + 1;
      const blocks = r.content as any[];
      const calls = blocks.filter((x: any) => x.type === 'tool_use');
      if (!calls.length)
        return finish({
          content: blocks
            .filter((x: any) => x.type === 'text')
            .map((x: any) => x.text)
            .join(''),
          action: ctx.actionFromTools,
        });
      if (i === MAX_PROVIDER_ROUNDS_PER_REPLY - 1) return stopBeforeToolLimit();
      msgs = [...msgs, { role: 'assistant', content: blocks }];
      const results = [];
      for (const c of calls) {
        const result = await executeTool(c.name, c.input, ctx);
        noteAction(ctx, c.name, result);
        results.push({ type: 'tool_result', tool_use_id: c.id, content: JSON.stringify(result) });
      }
      msgs = [...msgs, { role: 'user', content: results }];
    }
    throw new Error('Agent reached tool call limit');
  }
  if (process.env.OPENAI_API_KEY) {
    const { default: OpenAI } = await import('openai');
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 30_000, maxRetries: 0 });
    return askOpenAi(client, { model: process.env.LLM_MODEL || 'gpt-4o-mini', max_tokens: 900 });
  }
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GCP_API_KEY;
  if (geminiKey) {
    try {
      const { GoogleGenAI } = await import('@google/genai');
      const client = new GoogleGenAI({ apiKey: geminiKey, httpOptions: { timeout: 30_000 } });
      let contents: any[] = (await chatHistory(ctx, message)).map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));
      for (let i = 0; i < MAX_PROVIDER_ROUNDS_PER_REPLY; i++) {
        const r = await geminiGenerate(client, {
          contents,
          config: {
            systemInstruction: prompt,
            maxOutputTokens: 900,
            tools: [{ functionDeclarations: defs as any }],
          },
        });
        inputTokens += Number(r.usageMetadata?.promptTokenCount || 0);
        outputTokens += Number(r.usageMetadata?.candidatesTokenCount || 0);
        usedModel = r.modelVersion || usedModel;
        ctx.providerCalls = (ctx.providerCalls || 0) + 1;
        const calls = r.functionCalls || [];
        if (!calls.length) {
          aiHealth.last_ok = new Date().toISOString();
          return finish({ content: r.text || '', action: ctx.actionFromTools });
        }
        if (i === MAX_PROVIDER_ROUNDS_PER_REPLY - 1) return stopBeforeToolLimit();
        const parts = [];
        for (const call of calls) {
          const result = await executeTool(call.name || '', call.args || {}, ctx);
          noteAction(ctx, call.name || '', result);
          parts.push({ functionResponse: { name: call.name, response: { result } } });
        }
        contents = [
          ...contents,
          { role: 'model', parts: r.candidates?.[0]?.content?.parts || [] },
          { role: 'user', parts },
        ];
      }
      throw new Error('Agent reached tool call limit');
    } catch (error) {
      console.error('Gemini provider unavailable, using fallback', error);
      if (ctx.property?.id && ctx.usageKey) {
        await recordAiUsage({
          propertyId: ctx.property.id,
          idempotencyKey: ctx.usageKey,
          provider: 'gemini',
          model: usedModel,
          inputTokens,
          outputTokens,
          conversationId: ctx.conversation_id || null,
          messageId: ctx.messageId || null,
          status: 'unknown',
          metadata: { provider_calls: ctx.providerCalls || 0, outcome: 'provider_response_uncertain' },
        }).catch((ledgerError) => console.error('AI usage uncertainty write failed', ledgerError));
      }
      aiHealth.last_error = {
        at: new Date().toISOString(),
        status: String(
          (error as any)?.status ??
            String((error as any)?.message || '').match(/"code":\s*(\d{3})/)?.[1] ??
            'other',
        ),
      };
      return (await committedReply(ctx)) || mockAgent(message, ctx);
    }
  }
  return mockAgent(message, ctx);
}
// Gemini quá tải (503 "high demand") / hết lượt tạm thời (429) → chờ 1,5 giây hỏi lại, rồi hỏi mẫu dự phòng, sau cùng mới dùng câu soạn sẵn
// (câu soạn sẵn không hiểu ngữ cảnh: khách vừa gửi tên + SĐT đặt bàn lại bị hỏi "muốn đặt món nào").
// Tình trạng AI cho /version (không chứa khoá): có khoá không, lần lỗi gần nhất (mã lỗi), lần trả lời được gần nhất
// dify_error ghi riêng: Dify lỗi rồi ChatGPT lỗi tiếp thì last_error chỉ còn lỗi của ChatGPT.
type AiError = { at: string; status: string } | null;
export const aiHealth: { last_error: AiError; dify_error: AiError; last_ok: string | null } = {
  last_error: null,
  dify_error: null,
  last_ok: null,
};
export const aiProvider = () =>
  (process.env.DIFY_API_KEY ? 'dify+' : '') +
  (process.env.CHATGPT_API_KEY ? `chatgpt+${backupProvider()}` : backupProvider());
const backupProvider = () =>
  process.env.ANTHROPIC_API_KEY
    ? 'anthropic'
    : process.env.OPENAI_API_KEY
      ? 'openai'
      : process.env.GEMINI_API_KEY || process.env.GCP_API_KEY
        ? 'gemini'
        : 'none';
export const geminiBusy = (e: any) =>
  /\b(429|500|503)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|overloaded|high demand/i.test(
    String(e?.status ?? '') + ' ' + String(e?.message ?? e),
  );
export async function geminiGenerate(
  client: any,
  req: any,
  wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms)),
) {
  const main = process.env.LLM_MODEL || 'gemini-3.5-flash-lite',
    backup = process.env.LLM_BACKUP_MODEL || 'gemini-3.1-flash-lite';
  const tries: [string, number][] = [
    [main, 0],
    [main, 1500],
    [backup, 500],
  ];
  let last: any,
    slowModel = '';
  for (const [model, ms] of tries) {
    if (model === slowModel) continue; // mẫu vừa quá giờ chờ: không chờ lại lần nữa
    if (ms) await wait(ms);
    try {
      // mẫu chính thường trả lời trong 1–4 giây: treo quá 12 giây thì hỏi mẫu dự phòng, không để khách chờ 30 giây
      const timeout = model === main ? 12_000 : 30_000;
      return await client.models.generateContent({
        ...req,
        model,
        config: { ...req.config, httpOptions: { timeout } },
      });
    } catch (e) {
      last = e;
      // quá giờ chờ, hoặc mẫu không còn (404: Google ngừng mẫu) → bỏ mẫu này, hỏi thẳng mẫu dự phòng
      const timedOut =
        /aborted|timed? ?out|ETIMEDOUT|deadline|\b504\b/i.test(String((e as any)?.message ?? e)) ||
        /\b404\b|NOT_FOUND/.test(String((e as any)?.status ?? '') + ' ' + String((e as any)?.message ?? ''));
      if (!timedOut && !geminiBusy(e)) throw e;
      if (timedOut) slowModel = model;
      console.error('Gemini bận, thử lại', model, String((e as any)?.status ?? ''));
    }
  }
  throw last;
}
function actionFor(name: string, result: any) {
  if (result?.error || result?.need_confirmation) return { type: 'NONE' };
  if (name === 'get_menu') return { type: 'MENU', data: result };
  if (name === 'check_tables') return { type: 'TABLES', data: result };
  if (name === 'book_table') return { type: 'BOOKING', data: result };
  if (name === 'create_order' && !result?.staff_notified) return { type: 'ORDER', data: result };
  if (name === 'handoff_to_human' && !result?.noted) return { type: 'HANDOFF', data: result };
  return { type: 'NONE' };
}
// Đơn / bàn đã ghi thật vào DB thì giữ lại, kể cả khi công cụ sau (vd. get_menu) đổi actionFromTools.
function noteAction(ctx: any, name: string, result: any) {
  ctx.actionFromTools = actionFor(name, result);
  // đơn đã tạo, báo lỗi, hoặc đã chuyển nhân viên: không còn chờ khách xác nhận
  if ((name === 'create_order' && !result?.need_confirmation) || result?.mode === 'human')
    ctx.readBack = null;
  if (['ORDER', 'BOOKING'].includes(ctx.actionFromTools.type)) ctx.committedAction = ctx.actionFromTools;
}
// AI lỗi SAU khi đã tạo đơn / giữ bàn: không chạy câu soạn sẵn (có thể tạo lại hoặc nói sai), mà trả câu
// xác nhận theo đúng kết quả đã ghi, kèm thẻ đơn / bàn, và báo nhân viên kiểm tra.
export async function committedReply(ctx: any) {
  const action = ctx?.committedAction;
  if (!action) return null;
  const order = action.type === 'ORDER';
  await flagStaff(
    ctx.conversation_id,
    `AI đã ${order ? 'tạo đơn' : 'giữ bàn'} nhưng mất kết nối trước khi trả lời xong. Nhân viên vui lòng kiểm tra rồi nhắn khách.`,
  ).catch(() => {});
  const lang = ctx.conversation_id ? await guestLanguage(ctx.conversation_id).catch(() => 'vi') : 'vi';
  const content =
    lang === 'en'
      ? `We have noted your ${order ? 'order' : 'table booking'}. Our staff will check and message you shortly.`
      : `Dạ em đã ghi nhận ${order ? 'đơn' : 'yêu cầu giữ bàn'} của anh/chị, nhân viên sẽ kiểm tra và nhắn lại ngay ạ.`;
  return { content, action };
}
