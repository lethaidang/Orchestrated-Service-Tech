// Fallback F&B restaurant host receptionist when no LLM API key is configured or provider fails.
import { query } from '../db.js';
import { getProfile } from './profile.js';
import { fold, MARK, matchRoom, extractFromChat, inferDiningTime, type Turn, type Room } from './extract.js';
export { fold, MARK, matchRoom };

const vnd = (n: any) => `${Number(n).toLocaleString('vi-VN')}đ`;
const hhmm = (t: any) => String(t || '').slice(0, 5);
const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const pick = (arr: string[], seed: number) => arr[Math.abs(seed) % arr.length];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

type Ctx = { property: any; services?: any[]; conversation_id?: string | null };

export async function loadHistory(id?: string | null): Promise<Turn[]> {
  if (!id) return [];
  const rows = (
    await query<any>(
      "select role,content,tool_name,tool_payload from public.messages where conversation_id=$1 and role in ('guest','ai','staff','tool') and delivery_status is distinct from 'draft' order by created_at,id",
      [id]
    )
  ).rows;
  return rows.slice(-60).map((r: any) => ({
    ...r,
    content: String(r.content || ''),
    tool_payload: typeof r.tool_payload === 'string' ? safeJson(r.tool_payload) : r.tool_payload,
  }));
}

const safeJson = (s: string) => {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
};

export async function roomTypes(propertyId: string): Promise<Room[]> {
  return (
    await query<any>(
      'select id room_type_id,name,description,max_adults,base_price,tags,pets_allowed from public.room_types where property_id=$1 and is_active order by base_price',
      [propertyId]
    )
  ).rows;
}

async function knownFromChat(history: Turn[], saved: any, rooms: Room[]) {
  const { inferDates } = await import('./agent.js');
  const ex = extractFromChat(history, rooms, inferDates);
  return {
    full_name: saved?.full_name || ex.full_name || null,
    phone: saved?.phone || ex.phone || null,
    dining_time: saved?.dining_time || ex.dining_time || null,
    special_requests: saved?.special_requests || ex.special_requests || null,
  };
}

const callName = (full?: string | null) => {
  if (!full) return '';
  const p = String(full).trim().split(/\s+/);
  return ' ' + (p.length > 1 && /^(anh|em|chị|chi)$/i.test(p.at(-1)!) ? p.slice(-2).join(' ') : p.at(-1));
};

const VI_WORDS = /\b(ban|gia|khong|cho|minh|em|anh|chi|dat|ngay|nguoi|bao nhieu|duoc|nhe|nha|vay|oi|toi|muon|con|di|den|tu|co|mon|thuc don|nha hang|an)\b/g;
const EN_WORDS =
  /\b(hi|hello|hey|what|when|where|which|how|do|does|is|are|there|can|could|would|i|we|my|table|tables|menu|dinner|lunch|price|prices|open|hours|available|availability|book|booking|people|guests|thanks|thank|please|wine|vegetarian|vip|birthday|yes|sure|the|you|your|have)\b/g;

export function langOf(text: string): 'vi' | 'en' | null {
  const t = String(text || '');
  if (/[à-ỹđ]/i.test(t)) return 'vi';
  const en = (t.toLowerCase().match(EN_WORDS) || []).length;
  const vi = (fold(t).match(VI_WORDS) || []).length;
  if (en > vi) return 'en';
  if (vi > en) return 'vi';
  return null;
}

function guestLang(message: string, history: Turn[]): 'vi' | 'en' {
  const own = langOf(message);
  if (own) return own;
  for (const h of [...history].reverse()) {
    if (h.role === 'guest') {
      const l = langOf(h.content);
      if (l) return l;
    }
  }
  return 'vi';
}

const AMENITIES: [RegExp, string, string][] = [
  [/dau xe|do xe|gui xe|bai xe|de xe|parking|park|o to|xe hoi/, 'chỗ đậu xe ô tô/xe máy', 'parking'],
  [/wifi|wi-fi|internet/, 'Wi-Fi tại nhà hàng', 'Wi-Fi'],
  [/ghe tre em|em be|tre em|high chair|baby chair/, 'ghế trẻ em', 'high chairs for children'],
  [/mang ruou|phu thu ruou|corkage|ruou ngoai|banh kem|mang banh/, 'phụ thu mang rượu/bánh kem bên ngoài', 'outside wine or cake corkage policy'],
  [/hoa don do|vat|xuat hoa don|invoice/, 'xuất hóa đơn VAT', 'VAT invoicing'],
  [/hut thuoc|smok/, 'khu vực hút thuốc', 'smoking area'],
  [/halal|gluten|di ung|allergy/, 'lưu ý dị ứng/chế độ ăn riêng', 'allergies or special dietary requests'],
];

const FEATURES = /san vuon|ngoai troi|garden|outdoor|trong nha|may lanh|indoor|quay bar|chef|bar|vip|rieng tu|private|sinh nhat|tiec|hen ho|cua so|yen tinh|quiet/;

const people = (s: string) => {
  const m = s.match(/(\d+)\s*(?:người lớn|người|nguoi|khách|khach|ng\b|pax|adults?|guests?|people|persons?)/i);
  const n = m ? Number(m[1]) : NaN;
  return n >= 1 && n <= 30 ? n : undefined;
};

export async function ownerAnswer(propertyId: string, topic: string): Promise<string | null> {
  if (!propertyId) return null;
  const row = (
    await query<any>('select content from public.kb_chunks where property_id=$1 and source=$2 order by id desc limit 1', [
      propertyId,
      'owner_answer:' + topic,
    ])
  ).rows[0];
  return row ? String(row.content).split('\n').slice(1).join('\n').trim() || null : null;
}

export async function recordOpenQuestion(propertyId: string, conversationId: string | null | undefined, question: string, topic: string) {
  if (!propertyId || !conversationId) return;
  await query(
    "insert into public.open_questions(property_id,conversation_id,question,topic) select $1,$2,$3,$4 where not exists(select 1 from public.open_questions where conversation_id=$2 and topic=$4 and status='open')",
    [propertyId, conversationId, question.trim(), topic]
  );
}

export function ownerTopicOf(raw: string) {
  const q = fold(raw);
  const amen = AMENITIES.find(([re]) => re.test(q));
  return /thanh toan|tra tien|tien mat|cash|card|visa|chuyen khoan|\bpay/.test(q)
    ? 'payment'
    : /chinh sach|policy|hoan coc|hoan tien|refund/.test(q)
      ? 'policy'
      : amen
        ? 'amen:' + amen[1]
        : 'khac';
}

async function topicAnswer(raw: string, ctx: Ctx, rooms: Room[], en: boolean): Promise<{ key: string; text: string } | null> {
  const L = (vi: string, e: string) => (en ? e : vi);
  const q = fold(raw);
  const p = ctx.property || {};
  const A = (key: string, text: string) => ({ key, text });

  const owner = async (key: string, fallback: string) => {
    const a = await ownerAnswer(p.id, key);
    if (a) return A(key, a);
    await recordOpenQuestion(p.id, ctx.conversation_id, raw, key);
    return A(key, fallback);
  };

  const services: any[] =
    ctx.services || (p.id ? (await query<any>('select name,price,unit from public.services where property_id=$1 and is_active', [p.id])).rows : []);
  const words = new Set(q.match(/[a-z0-9]+/g) || []);
  const price = (s: any) => `${vnd(s.price)}${s.unit ? '/' + s.unit : ''}`;

  if (/(ban|em|day) la (nguoi|bot|ai|robot|may)|la bot|chatbot|\bbot\b|are you (a )?(bot|human|real|robot|ai)/.test(q)) {
    return A(
      'bot',
      L(
        `Dạ em là trợ lý đặt bàn AI của ${p.name || 'nhà hàng'} 🤖 Em hỗ trợ kiểm tra bàn trống, giới thiệu thực đơn và ghi nhận đặt bàn 24/7; cần gặp nhân viên trực tiếp thì anh/chị nhắn "gặp lễ tân" nhé!`,
        `I'm the AI host assistant for ${p.name || 'the restaurant'} 🤖 I help check table availability, menus, and bookings 24/7 — just say "talk to staff" anytime you prefer a human host.`
      )
    );
  }

  // Menu / Set Menu / Birthday decor / Vegetarian queries
  const matchedSvcs = services.filter((s) => {
    const sf = fold(s.name);
    if (/wagyu|bo|steak|ruou vang|wine/.test(q) && /wagyu|ruou vang/.test(sf)) return true;
    if (/hai san|seafood/.test(q) && /hai san/.test(sf)) return true;
    if (/chay|vegetarian|vegan/.test(q) && /chay/.test(sf)) return true;
    if (/sinh nhat|ky niem|trang tri|decor|birthday|anniversary/.test(q) && /sinh nhat|trang tri/.test(sf)) return true;
    if (/tiec nhom|combo|doan/.test(q) && /tiec nhom|combo/.test(sf)) return true;
    const w = (sf.match(/[a-z0-9]{3,}/g) || []) as string[];
    const hit = w.filter((x) => words.has(x)).length;
    return hit >= 2;
  });

  if (matchedSvcs.length && !/con ban|trong ban|dat ban/.test(q)) {
    return A(
      'svc:' + matchedSvcs.map((s) => s.name).join(','),
      L(
        `Dạ có ạ 🍽️ Hiện ${p.name || 'nhà hàng'} đang phục vụ:\n${matchedSvcs.map((s) => `• ${s.name}: ${price(s)}`).join('\n')}\nAnh/chị có muốn em đặt trước kèm với bàn luôn không ạ?`,
        `Yes 🍽️ At ${p.name || 'our restaurant'} we currently offer:\n${matchedSvcs.map((s) => `• ${s.name}: ${price(s)}`).join('\n')}\nWould you like me to pre-order this with your table?`
      )
    );
  }

  if (/thuc don|menu|mon an|set menu|goi mon|do an|food|dishes/.test(q) && services.length) {
    return A(
      'menu',
      L(
        `Dạ đây là các set menu & gói tiệc nổi bật tại ${p.name || 'nhà hàng'} ạ 🍽️\n${services.map((s) => `• ${s.name}: ${price(s)}`).join('\n')}\nNgoài ra nhà hàng còn có thực đơn gọi món (à la carte) phong phú tại bàn. Anh/chị muốn đặt bàn ngày giờ nào và mấy khách ạ?`,
        `Here are our featured set menus & dining packages at ${p.name || 'our restaurant'} 🍽️\n${services.map((s) => `• ${s.name}: ${price(s)}`).join('\n')}\nWe also offer a full à la carte menu at the table. What date, time, and party size would you like to book?`
      )
    );
  }

  const pct = Number(p.deposit_pct || 30);
  if (/dat coc|tien coc|\bcoc\b|deposit/.test(q)) {
    return A(
      'deposit',
      L(
        `Dạ nhà hàng nhận cọc giữ bàn ${pct}% theo mức gói khu vực (chủ yếu áp dụng cho Phòng VIP, bàn đẹp hoặc đoàn đông) qua mã VietQR 💳 Tiền cọc sẽ được khấu trừ 100% trực tiếp vào hóa đơn dùng bữa ạ.`,
        `We take a ${pct}% deposit via VietQR for VIP rooms, prime zones, or group bookings 💳 The deposit is 100% credited toward your final dining bill.`
      )
    );
  }

  if (/thanh toan|tra tien|the tin dung|\bthe\b.*(visa|master|ngan hang)|visa|mastercard|card|tien mat|cash|chuyen khoan|momo|pay/.test(q)) {
    return A(
      'payment',
      L(
        'Dạ nhà hàng hỗ trợ thanh toán tiền mặt, chuyển khoản VietQR và quẹt thẻ Visa/Mastercard tại bàn ạ 💳 Phần đặt cọc giữ bàn sẽ thanh toán qua mã QR ngân hàng.',
        'We accept cash, VietQR bank transfer, and Visa/Mastercard at the table 💳 Table deposits are settled via bank QR.'
      )
    );
  }

  if (/chinh sach|policy|mat coc|hoan coc|hoan tien|refund|duoc hoan|giu ban/.test(q)) {
    return A(
      'policy',
      L(
        'Dạ nhà hàng giữ bàn tối đa 15 phút từ khung giờ đã đặt ạ. Nếu cần dời giờ hoặc đổi số lượng khách, anh/chị báo trước ít nhất 2 tiếng để lễ tân sắp xếp chu đáo và bảo lưu tiền cọc nhé 🙏',
        'We hold reserved tables for up to 15 minutes past your booking time. If you need to reschedule or adjust party size, please let us know at least 2 hours in advance so we can keep your deposit valid 🙏'
      )
    );
  }

  if (/thu cung|cho meo|\bcho\b.*(mang|dem|nuoi)|\bmeo\b|\bpets?\b|\bdog\b|\bcat\b/.test(q)) {
    const ok = rooms.filter((r) => r.pets_allowed);
    return A(
      'pets',
      ok.length
        ? L(
            `Dạ có ạ 🐶 Bé cưng được đi cùng anh/chị tại khu vực ${ok.map((r) => r.name).join(', ')} ạ. Mình đi mấy người và dùng bữa ngày giờ nào để em giữ bàn đẹp nhé?`,
            `Yes 🐶 Pets are welcome in our ${ok.map((r) => r.name).join(', ')} area. What date, time, and party size would you like to book?`
          )
        : L('Dạ tiếc quá, hiện khu vực dùng bữa bên em chưa nhận thú cưng ạ 🙏', 'Sorry, our dining areas are currently pet-free 🙏')
    );
  }

  if (/gio mo cua|may gio mo|may gio dong|opening|hours|open|close|phuc vu/.test(q)) {
    const open = hhmm(p.check_in_time || '10:30');
    const close = hhmm(p.check_out_time || '22:30');
    return A(
      'hours',
      L(
        `Dạ ${p.name || 'nhà hàng'} mở cửa phục vụ từ ${open} đến ${close} hằng ngày (nhận gọi món cuối lúc 21:45) ạ 🕰️ Anh/chị định ghé dùng bữa trưa hay tối để em giữ bàn nhé?`,
        `${p.name || 'Our restaurant'} is open daily from ${open} to ${close} (last order at 21:45) 🕰️ Would you like to reserve a table for lunch or dinner?`
      )
    );
  }

  const amen = AMENITIES.find(([re]) => re.test(q));
  if (amen) {
    if (/ghe tre em|em be|high chair|baby chair/.test(q)) {
      return A(
        'amen:kids',
        L(
          'Dạ nhà hàng có sẵn ghế trẻ em miễn phí ạ 👶 Khi đặt bàn anh/chị nhắn số lượng ghế cần chuẩn bị để em set up sẵn trước khi gia đình mình tới nhé.',
          'Yes, complimentary high chairs are available 👶 Just let us know how many you need when booking so we can set them up in advance.'
        )
      );
    }
    if (/dau xe|do xe|gui xe|bai xe|parking|o to/.test(q)) {
      return A(
        'amen:parking',
        L(
          `Dạ nhà hàng có bãi giữ xe máy miễn phí ngay trước cửa và chỗ đậu ô tô thuận tiện gần ${p.address || 'nhà hàng'} (nhân viên bảo vệ hỗ trợ hướng dẫn) ạ 🚗`,
          `We offer complimentary motorbike parking right in front and convenient car parking near ${p.address || 'the restaurant'} with attendant assistance 🚗`
        )
      );
    }
    return owner(
      'amen:' + amen[1],
      L(
        `Dạ về ${amen[1]} em xin phép xác nhận lại với quản lý nhà hàng để báo anh/chị chính xác nhất nhé ạ 🙏 Lễ tân sẽ nhắn lại mình ngay.`,
        `Good question! Let me confirm ${amen[2]} with our restaurant manager so I give you the exact details 🙏 Our host will reply shortly.`
      )
    );
  }

  if (/dia chi|\bo dau\b|\bcho nao\b|chi duong|duong (di|den|toi)|address|where|location|direction|ban do|\bmap\b/.test(q) && p.address) {
    const open = hhmm(p.check_in_time || '10:30');
    const close = hhmm(p.check_out_time || '22:30');
    return A(
      'address',
      L(
        `Dạ ${p.name || 'nhà hàng'} ở tại ${p.address} ạ 📍 Giờ mở cửa ${open} – ${close} hằng ngày. Anh/chị tìm tên quán trên Google Maps là tới ngay, cần giữ bàn trước thì nhắn em ngày giờ nhé!`,
        `We're located at ${p.address} 📍 Open daily ${open} – ${close}. Just search us on Google Maps, and let me know if you'd like to reserve a table!`
      )
    );
  }

  const n = people(raw);
  if (n && rooms.length && /ban nao|khu vuc|phong vip|hop|vua|du cho|table for|which zone|which area|fit|enough|co ban/.test(q)) {
    const fits = rooms.filter((r) => Number(r.max_adults) >= n);
    return A(
      'fit',
      fits.length
        ? L(
            `Dạ nhóm ${n} khách thì các khu vực sau rất phù hợp ạ:\n${fits.map((r) => `• ${r.name} (tối đa ${r.max_adults} khách): gói giữ bàn ${vnd(r.base_price)}`).join('\n')}\nAnh/chị định dùng bữa vào ngày và khung giờ nào để em kiểm tra bàn trống nhé? 😊`,
            `For a party of ${n}, these seating zones are a great fit:\n${fits.map((r) => `• ${r.name} (up to ${r.max_adults} guests): ${vnd(r.base_price)} package`).join('\n')}\nWhat date and time would you like to dine so I can check availability? 😊`
          )
        : L(
            `Dạ đoàn ${n} khách bên em có thể ghép bàn dài tại Phòng VIP hoặc khu Sân Vườn (mỗi khu phục vụ tới ${Math.max(...rooms.map((r) => Number(r.max_adults)))} khách/bàn). Anh/chị cho em ngày giờ dùng bữa để lễ tân sắp xếp nhé!`,
            `For ${n} guests we can arrange combined tables or our VIP area. Please share your preferred date and time so our host team can arrange it!`
          )
    );
  }

  if (/gia|bao nhieu|price|cost|how much|minimum spend/.test(q) && rooms.length) {
    return A(
      'price',
      L(
        `Dạ mức gói giữ bàn / chi tiêu tối thiểu theo khu vực tại ${p.name || 'nhà hàng'} như sau ạ (khấu trừ 100% vào hóa đơn):\n${rooms.map((r) => `• ${r.name} (tối đa ${r.max_adults} khách): ${vnd(r.base_price)}`).join('\n')}\nAnh/chị dự định ghé ngày giờ nào và mấy người để em kiểm tra bàn trống nhé 😊`,
        `Here are our seating zones and package / minimum spend rates (100% credited to your bill):\n${rooms.map((r) => `• ${r.name} (up to ${r.max_adults} guests): ${vnd(r.base_price)}`).join('\n')}\nShare your date, time, and party size and I'll check availability right away 😊`
      )
    );
  }

  const want =
    matchRoom(rooms, raw) ||
    (FEATURES.test(q)
      ? rooms.find((r) => {
          const all = fold([r.name, r.description, ...(r.tags || [])].join(' '));
          return (q.match(FEATURES) || []).some(
            (k) =>
              all.includes(k) ||
              (k === 'garden' && all.includes('san vuon')) ||
              (k === 'outdoor' && all.includes('ngoai troi')) ||
              (k === 'indoor' && all.includes('trong nha')) ||
              (k === 'private' && all.includes('rieng tu')) ||
              (k === 'quiet' && all.includes('yen tinh'))
          );
        })
      : undefined);
  if (want) {
    return A(
      'room',
      L(
        `Dạ có ạ ✨ ${want.name}${want.description ? `: ${want.description.replace(/\.?$/, '.')}` : '.'} Sức chứa tối đa ${want.max_adults} khách, mức gói giữ bàn ${vnd(want.base_price)} (trừ 100% vào hóa đơn). Anh/chị định dùng bữa vào ngày giờ nào để em kiểm tra bàn trống nhé?`,
        `Yes ✨ ${want.name}${want.description ? ` — ${want.description.replace(/\.?$/, '.')}` : '.'} Seats up to ${want.max_adults} guests, ${vnd(want.base_price)} package (100% credited to your bill). What date and time would you like?`
      )
    );
  }

  if (/con ban|het ban|ban trong|available|availability|co ban|con cho|any tables?/.test(q)) {
    return A(
      'avail',
      L(
        'Dạ để em kiểm tra bàn trống ngay cho mình ạ 😊 Anh/chị dự định dùng bữa ngày nào, lúc mấy giờ và đi mấy khách ạ?',
        'Let me check table availability for you right away 😊 What date, time, and how many guests?'
      )
    );
  }

  if (/khu vuc|loai ban|cho ngoi|seating|zones?|areas?/.test(q) && rooms.length) {
    return A(
      'rooms',
      L(
        `Dạ ${p.name || 'nhà hàng'} có ${rooms.length} khu vực bàn ạ:\n${rooms.map((r) => `• ${r.name}: ${r.description || ''} (tối đa ${r.max_adults} khách)`).join('\n')}\nMình đi mấy khách và thích không gian nào để em gợi ý bàn đẹp nhất nhé 😊`,
        `We offer ${rooms.length} seating areas:\n${rooms.map((r) => `• ${r.name}: ${r.description || ''} (up to ${r.max_adults} guests)`).join('\n')}\nHow many guests are in your party? I'd love to suggest the best table 😊`
      )
    );
  }

  return null;
}

async function infoAnswer(text: string, ctx: Ctx, rooms: Room[], en: boolean) {
  const segs = text
    .split(/[?!\n]+|[.;]\s+|,\s*|\s+(?:và|với lại|and|also)\s+/iu)
    .map((s) => s.trim())
    .filter((s) => fold(s).replace(/[^a-z0-9]/g, '').length >= 3);
  const seen = new Map<string, string>();
  if (segs.length > 1) {
    for (const s of segs) {
      const a = await topicAnswer(s, ctx, rooms, en);
      if (a && !seen.has(a.key)) seen.set(a.key, a.text);
    }
  }
  if (seen.size < 2) {
    const a = await topicAnswer(text, ctx, rooms, en);
    return a?.text || [...seen.values()][0] || null;
  }
  const parts = [...seen.values()].slice(0, 3);
  return parts
    .map((x, i) => {
      let s = i < parts.length - 1 ? x.replace(/\s*[^.!?\n]*\?\s*$/u, '').trim() : x;
      if (i > 0) s = cap(s.replace(/^Dạ\s+/, ''));
      return s;
    })
    .join('\n\n');
}

export async function receptionReply(message: string, ctx: Ctx): Promise<{ content: string; action: any }> {
  const q = fold(message);
  const history = await loadHistory(ctx.conversation_id);
  const aiTurns = history.filter((t) => t.role === 'ai' || t.role === 'staff');
  const lastAi = aiTurns.at(-1)?.content || '';
  const seed = aiTurns.length;
  const rooms = ctx.property?.id ? await roomTypes(ctx.property.id) : [];
  const en = guestLang(message, history) === 'en';
  const L = (vi: string, e: string) => (en ? e : vi);
  const reply = (content: string, action: any = { type: 'NONE' }) => ({ content, action });

  const gm = q.match(
    /^\s*(xin chao|chao|hello|hi|hey|alo|a lo|good (morning|afternoon|evening))\b(\s+(ban|shop|em|anh|chi|ad|admin|nha hang|quan|ca nha|moi nguoi|there))?[\s,.!]*/
  );
  let body = message;
  if (gm) {
    const n = (gm[0].match(/\S+/g) || []).length;
    body = message.trim().split(/\s+/).slice(n).join(' ').replace(/^[,.!\s]+/, '');
  }
  const greetLine = L(
    `Dạ em chào anh/chị ạ 👋 Em là lễ tân ${ctx.property?.name || 'ChatOST'}.`,
    `Hello! 👋 Welcome to ${ctx.property?.name || 'ChatOST'}.`
  );
  if (gm && fold(body).replace(/[^a-z0-9]/g, '').length < 2) {
    return reply(
      `${greetLine} ${L(
        'Anh/chị đang muốn đặt bàn, xem thực đơn hay cần tư vấn khu vực ngồi cứ nhắn em nhé 🍽️',
        'Would you like to reserve a table, browse our set menus, or ask about seating zones? 🍽️'
      )}`
    );
  }
  const answer = await core(body, fold(body));
  if (!gm) return answer;
  const c = answer.content.replace(/^(Dạ\s+|Hello!?\s+)/, '');
  return { ...answer, content: `${greetLine} ${cap(c)}` };

  async function core(text: string, t: string): Promise<{ content: string; action: any }> {
    const no = /\b(khong can|khong a|khong nhe|thoi|de sau|chua can|goi tai ban|no thanks|not now|maybe later)\b|^(khong|no|nope)\b/.test(t);
    const yes = /^(co|vang|ok|oke|okay|uh|u|dc|duoc|yes|yeah|yep|sure|please|dat|chot)\b|dong y|dat truoc|dat giup|dat di|co a|co nhe|book it|go ahead/.test(t);

    const searchIdx = history.map((h) => (h.tool_name === 'check_available_rooms' && h.tool_payload?.result ? 1 : 0)).lastIndexOf(1);
    const search = searchIdx >= 0 ? history[searchIdx].tool_payload : null;
    const found: Room[] = search?.result || [];
    const after = searchIdx >= 0 ? history.slice(searchIdx + 1) : [];
    const doneIdx = after.map((h) => ((h.role === 'ai' || h.role === 'staff') && MARK.bookingDone.test(h.content) ? 1 : 0)).lastIndexOf(1);
    let chosen: Room | undefined;
    for (const h of after) {
      if (h.role === 'guest') {
        const m = matchRoom(found, h.content);
        if (m) chosen = m;
      }
    }
    let adults = people(text);
    if (!adults) {
      for (const h of [...history].reverse()) {
        if (h.role === 'guest') {
          const a = people(h.content);
          if (a) {
            adults = a;
            break;
          }
        }
      }
    }
    const { inferDates } = await import('./agent.js');
    const dates = inferDates(text);
    let diningTime = inferDiningTime(text);
    if (!diningTime) {
      for (const h of [...history].reverse()) {
        if (h.role === 'guest') {
          const tm = inferDiningTime(h.content);
          if (tm) {
            diningTime = tm;
            break;
          }
        }
      }
    }

    const lowText = text.normalize('NFC').toLowerCase();
    const marked = /[à-ỹđ]/i.test(text);
    const cancel = marked ? /(?<![\p{L}])(huỷ|hủy)(?![\p{L}])/u.test(lowText) : /\bhuy (dat|ban|booking|lich|don)\b|\bcancel\b/.test(t);
    const change = marked
      ? /(?<![\p{L}])(đổi|dời)\s+(ngày|giờ|lịch|bàn|đặt|sang|qua|booking)/u.test(lowText)
      : /\b(doi|reschedule|change)\b.*\b(ngay|gio|lich|dat ban|booking|reservation|time|date)\b/.test(t);
    const policyQ = /chinh sach|policy|mat coc|hoan coc|hoan tien|refund|duoc hoan/.test(t);
    if ((cancel || change) && !policyQ && !(change && dates && doneIdx < 0) && !(change && found.length && doneIdx < 0)) {
      if (ctx.conversation_id) {
        const { executeTool } = await import('./agent.js');
        await executeTool('handoff_to_human', { reason: cancel ? 'cancel_booking' : 'change_booking', summary: text }, ctx);
      }
      return reply(
        L(
          `Dạ em hiểu ạ 🙏 Em đã chuyển yêu cầu ${cancel ? 'huỷ' : 'đổi'} đặt bàn cho lễ tân xử lý ngay. Anh/chị gửi giúp em mã đặt bàn (FNB-...) hoặc tên + số điện thoại lúc đặt để lễ tân tra nhanh nhé.`,
          `Understood 🙏 I've passed your ${cancel ? 'cancellation' : 'change'} request to our host team. Please share your booking code (FNB-...) or the name and phone number used to book.`
        ),
        { type: 'HANDOFF' }
      );
    }

    if (MARK.offer.test(lastAi)) {
      if (no) {
        return reply(
          L(
            'Dạ không sao ạ 😊 Mình cứ tới bàn rồi xem thực đơn và gọi món trực tiếp cũng rất thoải mái. Anh/chị cần đặt bàn ngày giờ nào ạ?',
            'No problem at all 😊 You are welcome to order à la carte at the table. What date and time would you like to book?'
          )
        );
      }
      if (yes && !dates) {
        return reply(
          L(
            'Dạ tuyệt quá ạ 🍽️ Em đã ghi nhận món đặt trước. Anh/chị cho em xin ngày dùng bữa, khung giờ và số lượng khách để em kiểm tra bàn đẹp luôn nhé!',
            'Wonderful 🍽️ I noted your pre-order interest. What date, dining time, and number of guests should I check tables for?'
          )
        );
      }
    }

    if (dates && ctx.property?.id) {
      const { executeTool } = await import('./agent.js');
      const n = adults || 2;
      const list = (await executeTool('check_available_rooms', { ...dates, adults: n, dining_time: diningTime }, ctx)) as any[];
      const dayLabel = dm(dates.check_in);
      const timeLabel = diningTime ? ` lúc ${diningTime}` : '';
      const timeLabelEn = diningTime ? ` at ${diningTime}` : '';
      if (!list.length) {
        return reply(
          L(
            `Dạ tiếc quá, ngày ${dayLabel}${timeLabel} cho ${n} khách bên em tạm kín bàn mất rồi 😢 Anh/chị có thể chọn khung giờ hoặc ngày khác không ạ? Em kiểm tra lại ngay cho mình nhé.`,
            `So sorry, we're fully booked on ${dayLabel}${timeLabelEn} for ${n} guests 😢 Would another date or time work? I can check right away.`
          ),
          { type: 'DISPLAY_ROOM_CARDS', data: list }
        );
      }
      return reply(
        L(
          `Dạ ngày ${dayLabel}${timeLabel} cho ${n} khách${adults ? '' : ' (em tạm tính 2 khách, mình đi mấy người thì báo em nhé)'}, nhà hàng còn các khu vực bàn sau ạ:\n${list.map((r: any) => `• ${r.name} (còn ${r.available_rooms} bàn): gói giữ bàn ${vnd(r.total_price)}`).join('\n')}\nAnh/chị muốn chọn khu vực nào để em giữ bàn đẹp cho mình nhé 🍽️`,
          `Great news — on ${dayLabel}${timeLabelEn} for ${n} guest${n > 1 ? 's' : ''}, these dining zones are available:\n${list.map((r: any) => `• ${r.name} (${r.available_rooms} tables left): ${vnd(r.total_price)} package`).join('\n')}\nWhich zone would you like me to hold for you? 🍽️`
        ),
        { type: 'DISPLAY_ROOM_CARDS', data: list }
      );
    }

    const saved = ctx.conversation_id ? await getProfile(ctx.conversation_id) : null;
    const known = await knownFromChat(history, saved, rooms);
    const cur = [...history].map((h) => h.role).lastIndexOf('guest');
    const before = await knownFromChat(cur >= 0 ? history.slice(0, cur) : history, saved, rooms);
    const gaveInfo = (['full_name', 'phone', 'dining_time'] as const).some((k) => known[k] && !before[k]);
    const pickedNow = found.length && doneIdx < 0 ? matchRoom(found, text) : undefined;
    const first = callName(known.full_name);

    const nextAsk = () =>
      !known.full_name && !known.phone
        ? L(
            'Để em giữ bàn, anh/chị cho em xin tên và số điện thoại người đặt bàn nhé ạ.',
            'To hold your table, could I have your name and phone number?'
          )
        : !known.full_name
          ? L('Anh/chị cho em xin tên người đặt bàn nhé ạ.', 'May I have the name for the table reservation?')
          : !known.phone
            ? L(
                `Cho em xin số điện thoại của anh/chị${first} để lễ tân xác nhận giữ bàn nhé ạ.`,
                `Could I have your phone number${first ? ',' + first : ''} so our host can confirm your table?`
              )
            : !known.dining_time
              ? L(
                  'Anh/chị dự định ghé dùng bữa lúc mấy giờ ạ? (Nhà hàng mở cửa 10:30 – 22:30)',
                  'What time would you like to dine with us? (Open 10:30 – 22:30)'
                )
              : '';
    const finish = () =>
      L(
        `Dạ em đã ghi nhận đủ thông tin đặt bàn rồi ạ 🎉 Lễ tân sẽ gửi phiếu xác nhận và mã QR đặt cọc giữ bàn cho anh/chị${first} ngay. Nếu có lưu ý món chay, dị ứng hay trang trí sinh nhật thì cứ nhắn thêm em nhé!`,
        `All set, thank you${first ? ',' + first : ''}! 🎉 Our host will send your table confirmation slip and deposit QR shortly. Feel free to share any dietary notes or celebration requests!`
      );

    if (pickedNow && search) {
      const ask = nextAsk();
      const dayLabel = dm(search.arguments.check_in);
      const tm = known.dining_time || search.arguments.dining_time;
      const total = vnd((pickedNow as any).total_price);
      return reply(
        en
          ? `Wonderful choice ✨ ${pickedNow.name} on ${dayLabel}${tm ? ' at ' + tm : ''} (package ${total}, 100% credited to your bill). ${ask || finish()}`
          : `${pick(['Dạ chốt đẹp luôn ạ ✨ Em giữ', 'Dạ lựa chọn tuyệt vời ạ 🍽️ Em giữ', 'Dạ em lên đơn giữ'], seed)} ${pickedNow.name} ngày ${dayLabel}${tm ? ' lúc ' + tm : ''} (gói giữ bàn ${total}, trừ 100% vào hóa đơn). ${ask || finish()}`
      );
    }

    if (chosen && doneIdx < 0 && (MARK.askName.test(lastAi) || MARK.askPhone.test(lastAi) || MARK.askCountry.test(lastAi) || MARK.pickupAsk.test(lastAi))) {
      if (gaveInfo) {
        const ask = nextAsk();
        return reply(
          ask
            ? `${en ? pick(['Thank you!', 'Great, thanks.', 'Noted, thank you.'], seed) : pick(['Dạ em cảm ơn ạ.', 'Dạ vâng ạ.', 'Dạ em ghi nhận rồi ạ.'], seed)} ${ask}`
            : finish()
        );
      }
      let info = await infoAnswer(text, ctx, rooms, en);
      if (info) {
        const ask = nextAsk();
        const trimmed = info.replace(/\s*[^.!?\n]*\?\s*$/u, '').trim();
        if (ask && trimmed.length > 10) info = trimmed;
        return reply(ask ? `${info}\n\n${L('À, ', 'By the way, ')}${low(ask)}` : info);
      }
    }

    const info = await infoAnswer(text, ctx, rooms, en);
    if (info) return reply(info);

    if (/cam on|thank|tks|thanks|thx/.test(t)) {
      return reply(
        doneIdx >= 0 || chosen
          ? L(
              `Dạ em cảm ơn anh/chị đã chọn ${ctx.property?.name || 'nhà hàng'} ạ 💛 Hẹn sớm được đón tiếp anh/chị dùng bữa thật ngon miệng!`,
              `Thank you for dining with ${ctx.property?.name || 'us'} 💛 We look forward to welcoming you!`
            )
          : L('Dạ không có gì ạ 😊 Anh/chị cần hỗ trợ đặt bàn hay xem thực đơn cứ nhắn em nhé!', "You're welcome 😊 Let me know if you need help booking a table!")
      );
    }
    if (/tam biet|\bbye\b|hen gap|see you/.test(t)) {
      return reply(L('Dạ em chào anh/chị ạ, hẹn sớm gặp mình tại nhà hàng 🍽️', 'Goodbye! Hope to welcome you at our table soon 🍽️'));
    }
    if (/^(ok|oke|okay|vang|da|uh|u|duoc|dc|sure|alright|got it)( a| nhe| nha| roi)?[\s.!]*$/.test(t)) {
      return reply(
        chosen && doneIdx < 0 && nextAsk()
          ? `${L('Dạ vâng ạ.', 'Sure.')} ${nextAsk()}`
          : L('Dạ vâng ạ 😊 Anh/chị cần em hỗ trợ thêm gì cứ nhắn nhé!', 'Sure 😊 Anything else I can help with?')
      );
    }
    if (adults && people(text)) {
      const ask = chosen && doneIdx < 0 ? nextAsk() : '';
      if (ask) {
        return reply(`${L(`Dạ ${adults} khách ạ, em ghi nhận rồi 😊`, `${adults} guests, noted 😊`)} ${ask}`);
      }
      return reply(
        L(
          `Dạ nhóm ${adults} khách ạ, em ghi nhận rồi 😊 Anh/chị định ghé dùng bữa vào ngày và khung giờ nào để em kiểm tra bàn trống nhé?`,
          `Party of ${adults}, noted 😊 What date and time would you like to dine so I can check availability?`
        )
      );
    }
    if (/dat ban|book|reserve|muon an|giu ban|table|dinner|lunch|an toi|an trua/.test(t)) {
      return reply(
        L(
          'Dạ vâng ạ, em hỗ trợ mình đặt bàn ngay 🍽️ Anh/chị dự định ghé ngày nào, lúc mấy giờ và đi mấy khách ạ?',
          "Of course, I'd be happy to reserve a table 🍽️ What date, time, and how many guests?"
        )
      );
    }

    if (MARK.askDates.test(lastAi)) {
      return reply(
        L(
          'Dạ anh/chị cho em xin ngày dùng bữa (ví dụ tối nay, tối thứ 7 hoặc 20/12), khung giờ và số khách để em kiểm tra bàn trống ngay nhé 😊',
          'Please share your dining date (e.g. tonight, Saturday, or 20/12), time, and number of guests so I can check table availability 😊'
        )
      );
    }
    if (t.replace(/[^a-z]/g, '').length <= 4) {
      return reply(
        L(
          'Dạ em đây ạ 😊 Anh/chị cần đặt bàn, xem thực đơn set menu hay hỏi về phòng VIP cứ nhắn em nhé.',
          "I'm here 😊 Would you like to book a table, check our set menus, or inquire about a VIP room?"
        )
      );
    }
    return reply(
      en
        ? "Sorry, I didn't quite catch that 😅 Would you like to reserve a table, view our set menus, or ask about our seating zones? I can also connect you with our host team."
        : pick(
            [
              'Dạ em chưa hiểu rõ ý anh/chị lắm 😅 Mình đang muốn đặt bàn, xem thực đơn set menu hay hỏi về khu vực ngồi tại nhà hàng ạ? Em cũng có thể báo lễ tân trả lời trực tiếp cho mình nhé.',
              'Dạ câu này em chưa nắm rõ lắm 😅 Anh/chị nhắn thêm giúp em ngày giờ muốn đặt bàn hoặc món mình quan tâm nhé, hoặc em nhờ nhân viên nhà hàng hỗ trợ trực tiếp ạ.',
            ],
            seed
          )
    );
  }
}
