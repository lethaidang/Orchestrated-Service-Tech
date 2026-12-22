// Lễ tân "dự phòng" (chạy khi chưa có khoá API cho mô hình AI): đọc ngữ cảnh cả cuộc trò chuyện,
// biết đang ở bước nào (hỏi thông tin → báo phòng → chọn phòng → xin thông tin → chờ cọc) và trả lời tự nhiên,
// chỉ dùng dữ liệu thật của cơ sở lưu trú; điều gì không có dữ liệu thì hẹn kiểm tra với chủ nhà, không bịa.
// Trả lời bằng tiếng Việt, hoặc tiếng Anh nếu khách nhắn tiếng Anh; một tin có nhiều câu hỏi thì trả lời đủ.
import { query } from '../../db.js';
import { getProfile } from '../customer/index.js';
import { transcript } from '../inbox/index.js';
import { listRoomTypes, listServices } from '../../legacy/pricing.js';
import { detectGuestLanguage } from '../customer/index.js';
import { fold, MARK, matchRoom, extractFromChat, type Turn, type Room } from './extract.js';
export { fold, MARK, matchRoom };
const vnd = (n: any) => `${Number(n).toLocaleString('vi-VN')}đ`;
const hhmm = (t: any) => String(t || '').slice(0, 5);
const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const pick = (arr: string[], seed: number) => arr[Math.abs(seed) % arr.length];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

type Ctx = { property: any; services?: any[]; conversation_id?: string | null };

export async function loadHistory(id?: string | null, since?: Date | string | null): Promise<Turn[]> {
  if (!id) return [];
  // tin nhắn thoại đã chép lời (transcript) được đọc như lời khách / lễ tân đã nhắn
  const rows = await transcript(id, since);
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
const roomTypes = (propertyId: string): Promise<Room[]> => listRoomTypes(propertyId);

export { roomTypes };
// Những gì khách đã cho biết (hồ sơ đã lưu được ưu tiên, phần còn thiếu lấy từ đoạn chat).
async function knownFromChat(history: Turn[], saved: any, rooms: Room[]) {
  const { inferDates } = await import('./agent.js');
  const ex = extractFromChat(history, rooms, inferDates);
  return {
    full_name: saved?.full_name || ex.full_name || null,
    phone: saved?.phone || ex.phone || null,
    country: saved?.country || ex.country || null,
  };
}
// Gọi theo tên (chữ cuối); tên cuối trùng đại từ ("Tuấn Anh", "Bé Em") thì gọi 2 chữ cuối cho tự nhiên.
const callName = (full?: string | null) => {
  if (!full) return '';
  const p = String(full).trim().split(/\s+/);
  return ' ' + (p.length > 1 && /^(anh|em|chị|chi)$/i.test(p.at(-1)!) ? p.slice(-2).join(' ') : p.at(-1));
};

// ---------- Ngôn ngữ khách ----------
const VI_WORDS =
  /\b(phong|gia|khong|cho|minh|ban|em|anh|chi|dat|ngay|nguoi|bao nhieu|duoc|nhe|nha|vay|oi|toi|muon|con|di|den|tu|co)\b/g;
const EN_WORDS =
  /\b(hi|hello|hey|what|when|where|which|how|do|does|is|are|there|can|could|would|i|we|my|room|rooms|price|prices|check-?in|check-?out|airport|pickup|available|availability|book|booking|night|nights|people|guests|thanks|thank|please|wifi|breakfast|yes|sure|the|you|your|have)\b/g;
export function langOf(text: string): 'vi' | 'en' | 'ko' | 'zh' | 'ja' | null {
  const t = String(text || ''),
    detected = detectGuestLanguage(t);
  if (detected !== 'vi') return detected;
  if (/[à-ỹđ]/i.test(t)) return 'vi';
  const en = (t.toLowerCase().match(EN_WORDS) || []).length,
    vi = (fold(t).match(VI_WORDS) || []).length;
  if (en > vi) return 'en';
  if (vi > en) return 'vi';
  return null;
}
// Tin ngắn không rõ tiếng (tên, SĐT, "ok") thì theo tiếng khách dùng gần nhất.
function guestLang(message: string, history: Turn[]): 'vi' | 'en' | 'ko' | 'zh' | 'ja' {
  const own = langOf(message);
  if (own) return own;
  for (const h of [...history].reverse())
    if (h.role === 'guest') {
      const l = langOf(h.content);
      if (l) return l;
    }
  return 'vi';
}

const AMENITIES: [RegExp, string, string][] = [
  [/dau xe|do xe|gui xe|bai xe|de xe|parking|park/, 'chỗ đậu xe', 'parking'],
  [/wifi|wi-fi|internet/, 'wifi', 'Wi-Fi'],
  [/an sang|breakfast|bua sang/, 'bữa sáng', 'breakfast'],
  [/\bbep\b|nau an|kitchen|cook/, 'bếp nấu ăn', 'the kitchen'],
  [/ho boi|be boi|pool/, 'hồ bơi', 'a pool'],
  [/giat|laundry/, 'giặt ủi', 'laundry'],
  [/hut thuoc|smok/, 'việc hút thuốc', 'smoking'],
  [/may suoi|suoi am|heater|heating/, 'máy sưởi', 'heating'],
  [/dieu hoa|may lanh|air ?con/, 'điều hoà', 'air conditioning'],
  [/nong lanh|nuoc nong|hot water/, 'nước nóng', 'hot water'],
  [/may say|hair ?dryer/, 'máy sấy tóc', 'a hair dryer'],
  [/tivi|\btv\b|netflix/, 'TV', 'TV'],
  [/thang may|elevator|\blift\b/, 'thang máy', 'an elevator'],
  [/sac xe|ev charg/, 'sạc xe điện', 'EV charging'],
  [/thue xe|motorbike|scooter|bike rental/, 'thuê xe máy', 'motorbike rental'],
  [/bbq|nuong/, 'BBQ', 'BBQ'],
];
const FEATURES =
  /view|ban cong|balcony|bon tam|bathtub|yen tinh|quiet|rieng tu|private|rong rai|spacious|gia dinh|family|bungalow/;
const people = (s: string) => {
  const m = s.match(
    /(\d+)\s*(?:người lớn|người|nguoi|khách|khach|ng\b|pax|adults?|guests?|people|persons?)/i,
  );
  const n = m ? Number(m[1]) : NaN;
  return n >= 1 && n <= 20 ? n : undefined;
};

// ---------- Câu cần chủ nhà trả lời (open_questions → kb_chunks source 'owner_answer:<chủ đề>') ----------
export async function ownerAnswer(propertyId: string, topic: string): Promise<string | null> {
  if (!propertyId) return null;
  const row = (
    await query<any>(
      'select content from svc_ai.kb_chunks where property_id=$1 and source=$2 order by id desc limit 1',
      [propertyId, 'owner_answer:' + topic],
    )
  ).rows[0];
  return row ? String(row.content).split('\n').slice(1).join('\n').trim() || null : null;
}
// Mỗi hội thoại chỉ giữ một câu mở cho mỗi chủ đề.
export async function recordOpenQuestion(
  propertyId: string,
  conversationId: string | null | undefined,
  question: string,
  topic: string,
) {
  if (!propertyId || !conversationId) return;
  await query(
    "insert into svc_ai.open_questions(property_id,conversation_id,question,topic) select $1,$2,$3,$4 where not exists(select 1 from svc_ai.open_questions where conversation_id=$2 and topic=$4 and status='open')",
    [propertyId, conversationId, question.trim(), topic],
  );
}
// Chủ đề của câu khách (cùng khoá với topicAnswer) — dùng khi agent LLM chuyển cho lễ tân vì thiếu thông tin.
export function ownerTopicOf(raw: string) {
  const q = fold(raw),
    amen = AMENITIES.find(([re]) => re.test(q));
  return /thanh toan|tra tien|tien mat|cash|card|visa|chuyen khoan|\bpay/.test(q)
    ? 'payment'
    : /chinh sach|policy|hoan coc|hoan tien|refund/.test(q)
      ? 'policy'
      : amen
        ? 'amen:' + amen[1]
        : /bao xa|how far|\bnear\b|nearby|close to|gan (cho|trung tam|ho|bien)/.test(q)
          ? 'near'
          : 'khac';
}

// Câu hỏi thông tin (một chủ đề). key dùng để gộp khi khách hỏi nhiều câu trong một tin.
async function topicAnswer(
  raw: string,
  ctx: Ctx,
  rooms: Room[],
  en: boolean,
): Promise<{ key: string; text: string } | null> {
  const L = (vi: string, e: string) => (en ? e : vi),
    q = fold(raw),
    p = ctx.property || {},
    A = (key: string, text: string) => ({ key, text });
  // Chưa có dữ liệu → dùng câu chủ nhà đã trả lời cho đúng chủ đề này; chưa có thì ghi câu hỏi cho chủ nhà và hẹn kiểm tra lại.
  const owner = async (key: string, fallback: string) => {
    const a = await ownerAnswer(p.id, key);
    if (a) return A(key, a);
    await recordOpenQuestion(p.id, ctx.conversation_id, raw, key);
    return A(key, fallback);
  };
  const services: any[] = ctx.services || (p.id ? await listServices(p.id) : []);
  const words = new Set(q.match(/[a-z0-9]+/g) || []),
    price = (s: any) => `${vnd(s.price)}${s.unit ? '/' + s.unit : ''}`;
  const svc = services.find((s) => {
    const w = (fold(s.name).match(/[a-z0-9]+/g) || []) as string[];
    if (!w.length) return false;
    if (q.includes(w.join(' '))) return true;
    const hit = w.filter((x) => words.has(x)).length;
    return hit >= Math.min(2, w.length) && hit / w.length >= 0.5;
  });
  const airport = /san bay|airport|dua don|pick ?up|shuttle|transfer/.test(q);
  if (
    /(ban|em|day) la (nguoi|bot|ai|robot|may)|la bot|chatbot|\bbot\b|are you (a )?(bot|human|real|robot|ai)/.test(
      q,
    )
  )
    return A(
      'bot',
      L(
        `Dạ em là trợ lý AI của ${p.name || 'homestay'} 🤖 Em trả lời nhanh về phòng, giá và dịch vụ cả ngày lẫn đêm; cần gặp lễ tân thật thì mình cứ nhắn "gặp lễ tân" là em gọi ngay nhé!`,
        `I'm the AI assistant of ${p.name || 'the homestay'} 🤖 I can answer about rooms, prices and services any time — if you'd like a real person, just say "talk to staff" and I'll call our receptionist.`,
      ),
    );
  const pickupSvc =
    svc || (airport ? services.find((s) => /san bay|dua don|airport/.test(fold(s.name))) : undefined);
  if (pickupSvc) {
    const isPickup = airport || /san bay|dua don|airport/.test(fold(pickupSvc.name));
    const place = /lien khuong/.test(q) ? ' Liên Khương' : '';
    return A(
      'svc:' + pickupSvc.name,
      isPickup
        ? L(
            `Dạ có ạ 🚗 Bên em có xe đưa đón sân bay${place} tận nơi, giá ${price(pickupSvc)}, mình xuống máy bay là có xe đưa thẳng về homestay, khỏi lo bắt xe ạ. Anh/chị có muốn em đặt xe đón không ạ?`,
            `Yes! 🚗 We offer airport pickup${place} for ${price(pickupSvc)} — a car will be waiting when you land and take you straight to the homestay. Would you like me to book the pickup?`,
          )
        : L(
            `Dạ có ạ ✨ Bên em có dịch vụ ${pickupSvc.name.toLowerCase()}, giá ${price(pickupSvc)}. Anh/chị có muốn em đặt dịch vụ này cho mình không ạ?`,
            `Yes ✨ We offer ${pickupSvc.name} for ${price(pickupSvc)}. Would you like me to book this service for you?`,
          ),
    );
  }
  if (airport)
    return A(
      'airport',
      L(
        `Dạ hiện bên em chưa có dịch vụ đưa đón sân bay ạ. Mình đi taxi hoặc Grab về${p.address ? ` ${p.address}` : ' homestay'} cũng tiện lắm, cần em chỉ đường thì cứ nhắn nhé 😊`,
        `We don't offer airport pickup at the moment. A taxi or Grab to ${p.address || 'the homestay'} is easy — just message me if you need directions 😊`,
      ),
    );
  const pct = Number(p.deposit_pct || 30);
  if (
    /(khong|không|ko|chua|chưa|khong mang|không mang|khong co|không có).*(cccd|can cuoc|căn cước|hộ chiếu|ho chieu|giay to|giấy tờ)|(cccd|can cuoc|căn cước|hộ chiếu|ho chieu|giay to|giấy tờ).*(khong|không|ko|chua|chưa|khong mang|không mang|khong co|không có)/iu.test(
      raw,
    )
  )
    return A(
      'id_optional',
      L(
        'Dạ anh/chị không mang CCCD hoặc hộ chiếu cũng không sao ạ. Ảnh giấy tờ là tùy chọn; em vẫn tiếp tục giữ chỗ và hỗ trợ anh/chị theo thông tin đã cung cấp nhé. Nếu có trong ngày nhận phòng, anh/chị mang giấy tờ gốc theo quy định lưu trú là được ạ.',
        'Having no ID photo is not a problem. ID photos are optional, and we can continue the booking with the details you provided. You may bring the original document at check-in if available.',
      ),
    );
  if (/dat coc|tien coc|\bcoc\b|deposit/.test(q))
    return A(
      'deposit',
      L(
        `Dạ bên em nhận cọc ${pct}% tổng tiền phòng qua chuyển khoản mã QR ạ 💳 Khi mình chốt phòng, lễ tân sẽ gửi mã QR và phòng được giữ ngay khi bên em nhận cọc.`,
        `We take a ${pct}% deposit of the room total by bank transfer (QR code) 💳 Once you pick a room, our receptionist sends the QR and the room is held as soon as the deposit arrives.`,
      ),
    );
  if (
    /thanh toan|tra tien|the tin dung|\bthe\b.*(visa|master|ngan hang)|visa|mastercard|card|tien mat|cash|chuyen khoan|momo|pay/.test(
      q,
    )
  )
    return owner(
      'payment',
      L(
        'Dạ tiền cọc bên em nhận qua chuyển khoản bằng mã QR ạ 💳 Còn thanh toán phần còn lại bằng thẻ hay tiền mặt thì em xin kiểm tra lại với chủ nhà rồi báo mình ngay nhé.',
        'The deposit is paid by bank transfer via QR code 💳 For paying the rest by card or cash, let me double-check with the owner and get back to you.',
      ),
    );
  if (/chinh sach|policy|mat coc|hoan coc|hoan tien|refund|duoc hoan/.test(q))
    return owner(
      'policy',
      L(
        'Dạ chính sách huỷ và hoàn cọc em xin phép kiểm tra lại với chủ nhà để báo mình thật chính xác nhé ạ 🙏 Lễ tân sẽ nhắn lại mình ngay.',
        'Let me confirm the cancellation and refund policy with the owner so I give you the exact terms 🙏 Our receptionist will reply shortly.',
      ),
    );
  if (/thu cung|cho meo|\bcho\b.*(mang|dem|nuoi)|\bmeo\b|\bpets?\b|\bdog\b|\bcat\b/.test(q)) {
    const ok = rooms.filter((r) => r.pets_allowed);
    return A(
      'pets',
      ok.length
        ? L(
            `Dạ có ạ 🐶 Bé cưng được ở cùng mình tại ${ok.map((r) => r.name).join(', ')}${ok.length < rooms.length ? '; các phòng còn lại thì bên em chưa nhận thú cưng' : ''} ạ. Mình đi mấy người và ở ngày nào để em kiểm tra phòng trống nhé?`,
            `Yes 🐶 Pets are welcome in ${ok.map((r) => r.name).join(', ')}${ok.length < rooms.length ? ' (our other rooms are pet-free)' : ''}. Which dates and how many guests, so I can check availability?`,
          )
        : L(
            'Dạ tiếc quá, hiện bên em chưa nhận thú cưng ạ 🙏 Mong anh/chị thông cảm nhé.',
            'Sorry, we are not able to host pets at the moment 🙏',
          ),
    );
  }
  if (/check[ -]?in|nhan phong/.test(q) && p.check_in_time)
    return A(
      'checkin',
      L(
        `Dạ bên em nhận phòng từ ${hhmm(p.check_in_time)}${p.check_out_time ? ` và trả phòng trước ${hhmm(p.check_out_time)}` : ''} ạ. Mình dự định tới khoảng mấy giờ để em chuẩn bị phòng sẵn nhé?`,
        `Check-in is from ${hhmm(p.check_in_time)}${p.check_out_time ? ` and check-out is before ${hhmm(p.check_out_time)}` : ''}. Roughly what time will you arrive, so we can have the room ready?`,
      ),
    );
  if (/check[ -]?out|tra phong/.test(q) && p.check_out_time)
    return A(
      'checkout',
      L(
        `Dạ bên em trả phòng trước ${hhmm(p.check_out_time)} ạ. Mình cần ở muộn hơn thì báo em, em hỏi chủ nhà giúp nhé 😊`,
        `Check-out is before ${hhmm(p.check_out_time)}. If you need a late check-out, tell me and I'll ask the owner 😊`,
      ),
    );
  const amen = AMENITIES.find(([re]) => re.test(q));
  if (amen)
    return owner(
      'amen:' + amen[1],
      L(
        `Dạ về ${amen[1]} em xin phép kiểm tra lại với chủ nhà để trả lời mình cho thật chính xác nhé ạ 🙏 Lễ tân sẽ nhắn lại mình ngay.`,
        `Good question! Let me double-check ${amen[2]} with the owner so I give you an accurate answer 🙏 Our receptionist will get back to you shortly.`,
      ),
    );
  if (
    /gan (cho|trung tam|ho|bien|nha tho|ga|san)|bao xa|cach .*(km|bao)|how far|\bnear\b|nearby|close to/.test(
      q,
    ) &&
    p.address
  )
    return owner(
      'near',
      L(
        `Dạ homestay ở ${p.address} ạ 📍 Khoảng cách cụ thể tới chỗ mình hỏi em xin kiểm tra lại với chủ nhà để báo chính xác nhé.`,
        `We're at ${p.address} 📍 Let me check the exact distance with the owner so I don't guess.`,
      ),
    );
  if (
    /ten (khach san|homestay)|khach san ten gi|homestay ten gi|what (is )?(the )?(hotel|homestay) name|which hotel/.test(
      q,
    )
  )
    return A(
      'hotel_name',
      L(
        'Dạ em chưa có tên khách sạn được xác nhận trong dữ liệu ạ. Em xin phép chuyển anh/chị đến nhân viên để xác nhận đúng cơ sở hoặc anh/chị cho em biết tên khách sạn đang muốn đặt nhé.',
        'The hotel name is not confirmed in the available data. Please share the hotel name you intend to book, or I can hand this to our receptionist for confirmation.',
      ),
    );
  if (
    /dia chi|\bo dau\b|\bcho nao\b|chi duong|duong (di|den|toi)|di (the|nhu the) nao|address|where|location|direction|ban do|\bmap\b/.test(
      q,
    ) &&
    p.address
  )
    return A(
      'address',
      L(
        `Dạ homestay ở ${p.address} ạ 📍 Mình gõ địa chỉ này trên Google Maps là ra đường đi; cần em chỉ đường chi tiết thì cứ nhắn nhé!`,
        `We're at ${p.address} 📍 Just search this address on Google Maps for directions — happy to guide you if you need more help!`,
      ),
    );
  const n = people(raw);
  if (
    n &&
    rooms.length &&
    /phong nao|phong gi|hop|vua|du cho|o duoc|room for|which room|fit|enough|co phong|room/.test(q)
  ) {
    const fits = rooms.filter((r) => Number(r.max_adults) >= n);
    return A(
      'fit',
      fits.length
        ? L(
            `Dạ ${n} người thì mình ở vừa ạ:\n${fits.map((r) => `• ${r.name} (tối đa ${r.max_adults} người): từ ${vnd(r.base_price)}/đêm`).join('\n')}\nMình định ở từ ngày nào đến ngày nào để em kiểm tra phòng trống nhé? 😊`,
            `For ${n} guests these rooms fit:\n${fits.map((r) => `• ${r.name} (up to ${r.max_adults}): from ${vnd(r.base_price)}/night`).join('\n')}\nWhich dates would you like to stay, so I can check availability? 😊`,
          )
        : L(
            `Dạ ${n} người thì một phòng bên em chưa đủ chỗ ạ (phòng lớn nhất tối đa ${Math.max(...rooms.map((r) => Number(r.max_adults)))} người); mình có thể đặt 2 phòng. Mình định ở ngày nào để em kiểm tra nhé?`,
            `One room can't fit ${n} guests (our largest takes ${Math.max(...rooms.map((r) => Number(r.max_adults)))}), but you could book two rooms. Which dates would you like?`,
          ),
    );
  }
  if (/gia|bao nhieu|price|cost|how much|rate/.test(q) && rooms.length)
    return A(
      'price',
      L(
        `Dạ giá phòng bên em hiện tại như sau ạ:\n${rooms.map((r) => `• ${r.name} (tối đa ${r.max_adults} người): từ ${vnd(r.base_price)}/đêm`).join('\n')}\nGiá có thể thay đổi theo ngày, mình cho em ngày ở và số người để em báo giá chính xác nhé 😊`,
        `Here are our current room rates:\n${rooms.map((r) => `• ${r.name} (up to ${r.max_adults} guests): from ${vnd(r.base_price)}/night`).join('\n')}\nPrices vary by date — tell me your dates and number of guests for an exact quote 😊`,
      ),
    );
  const want =
    matchRoom(rooms, raw) ||
    (FEATURES.test(q)
      ? rooms.find((r) => {
          const all = fold([r.name, r.description, ...(r.tags || [])].join(' '));
          return (q.match(FEATURES) || []).some(
            (k) =>
              all.includes(k) ||
              (k === 'balcony' && all.includes('ban cong')) ||
              (k === 'bathtub' && all.includes('bon tam')) ||
              (k === 'family' && all.includes('gia dinh')) ||
              (k === 'quiet' && all.includes('yen tinh')) ||
              (k === 'private' && all.includes('rieng tu')),
          );
        })
      : undefined);
  if (want)
    return A(
      'room',
      L(
        `Dạ có ạ ✨ ${want.name}${want.description ? `: ${want.description.replace(/\.?$/, '.')}` : '.'} Giá từ ${vnd(want.base_price)}/đêm, tối đa ${want.max_adults} người. Anh/chị cho em ngày nhận và ngày trả phòng để em kiểm tra phòng trống chính xác nhé.`,
        `Yes ✨ ${want.name}${want.description ? ` — ${want.description.replace(/\.?$/, '.')}` : '.'} From ${vnd(want.base_price)}/night, up to ${want.max_adults} guests. Please share check-in and check-out dates so I can check availability accurately.`,
      ),
    );
  if (/con phong|het phong|phong trong|available|availability|vacan|co phong|con cho|any rooms?/.test(q))
    return A(
      'avail',
      L(
        'Dạ để em kiểm tra phòng trống cho mình liền ạ 😊 Anh/chị định ở từ ngày nào đến ngày nào, đi mấy người ạ?',
        'Let me check availability for you 😊 Which dates would you like to stay, and how many guests?',
      ),
    );
  if (/loai phong|nhung phong|phong nao|phong gi|cac phong|room types?|what rooms/.test(q) && rooms.length)
    return A(
      'rooms',
      L(
        `Dạ bên em có ${rooms.length} loại phòng ạ:\n${rooms.map((r) => `• ${r.name}: ${r.description || ''} (tối đa ${r.max_adults} người)`).join('\n')}\nMình đi mấy người để em gợi ý phòng hợp nhất nhé 😊`,
        `We have ${rooms.length} room types:\n${rooms.map((r) => `• ${r.name}: ${r.description || ''} (up to ${r.max_adults} guests)`).join('\n')}\nHow many of you are travelling? I'll suggest the best fit 😊`,
      ),
    );
  return null;
}
// Một tin có thể hỏi nhiều thứ ("giá phòng bao nhiêu và có đưa đón không") → trả lời đủ từng ý, chỉ giữ câu hỏi lại ở ý cuối.
async function infoAnswer(text: string, ctx: Ctx, rooms: Room[], en: boolean) {
  const segs = text
    .split(/[?!\n]+|[.;]\s+|,\s*|\s+(?:và|với lại|and|also)\s+/iu)
    .map((s) => s.trim())
    .filter((s) => fold(s).replace(/[^a-z0-9]/g, '').length >= 3);
  const seen = new Map<string, string>();
  if (segs.length > 1)
    for (const s of segs) {
      const a = await topicAnswer(s, ctx, rooms, en);
      if (a && !seen.has(a.key)) seen.set(a.key, a.text);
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
  const q = fold(message),
    history = await loadHistory(ctx.conversation_id),
    aiTurns = history.filter((t) => t.role === 'ai' || t.role === 'staff');
  const lastAi = aiTurns.at(-1)?.content || '',
    seed = aiTurns.length;
  const rooms = ctx.property?.id ? await roomTypes(ctx.property.id) : [];
  const en = guestLang(message, history) !== 'vi',
    L = (vi: string, e: string) => (en ? e : vi);
  const reply = (content: string, action: any = { type: 'NONE' }) => ({
    content: normalizeVietnameseAddress(content),
    action,
  });
  function normalizeVietnameseAddress(content: string) {
    return content.replace(/\bmình\b/giu, 'anh/chị').replace(/\bbạn\b/giu, 'anh/chị');
  }

  // Lời chào đứng đầu câu: chào lại, rồi trả lời phần còn lại (nếu có).
  const gm = q.match(
    /^\s*(xin chao|chao|hello|hi|hey|alo|a lo|good (morning|afternoon|evening))\b(\s+(ban|shop|em|anh|chi|ad|admin|homestay|ca nha|moi nguoi|there))?[\s,.!]*/,
  );
  let body = message;
  if (gm) {
    const n = (gm[0].match(/\S+/g) || []).length;
    body = message
      .trim()
      .split(/\s+/)
      .slice(n)
      .join(' ')
      .replace(/^[,.!\s]+/, '');
  }
  const greetLine = L(
    'Dạ em chào anh/chị ạ 👋 Em là trợ lý đặt phòng.',
    "Hello! 👋 I'm the receptionist. I can help you find and book a room.",
  );
  if (gm && fold(body).replace(/[^a-z0-9]/g, '').length < 2)
    return reply(
      `${greetLine} ${L('Anh/chị đang cần em hỗ trợ tìm phòng hay đặt lịch nhận/trả phòng ạ?', 'Are you looking for a room or would you like to arrange check-in and check-out dates?')}`,
    );
  const answer = await core(body, fold(body));
  if (!gm) return answer;
  const c = answer.content.replace(/^(Dạ\s+|Hello!?\s+)/, '');
  return { ...answer, content: `${greetLine} ${cap(c)}` };

  async function core(text: string, t: string): Promise<{ content: string; action: any }> {
    const no =
        /\b(khong can|khong a|khong nhe|thoi|de sau|chua can|tu di|tu bat|mac qua|dat qua|no thanks|not now|maybe later)\b|^(khong|no|nope)\b/.test(
          t,
        ),
      yes =
        /^(co|vang|ok|oke|okay|uh|u|dc|duoc|yes|yeah|yep|sure|please|dat|chot)\b|dong y|dat xe|dat giup|dat di|co a|co nhe|lay xe|book it|go ahead/.test(
          t,
        );
    const services: any[] = ctx.services || [];

    // Trạng thái đặt phòng: lần tìm phòng gần nhất, phòng khách đã chọn, đã chốt chưa.
    const searchIdx = history
      .map((h) => (h.tool_name === 'check_available_rooms' && h.tool_payload?.result ? 1 : 0))
      .lastIndexOf(1);
    const search = searchIdx >= 0 ? history[searchIdx].tool_payload : null;
    const found: Room[] = search?.result || [];
    const after = searchIdx >= 0 ? history.slice(searchIdx + 1) : [];
    const doneIdx = after
      .map((h) => ((h.role === 'ai' || h.role === 'staff') && MARK.bookingDone.test(h.content) ? 1 : 0))
      .lastIndexOf(1);
    let chosen: Room | undefined;
    for (const h of after)
      if (h.role === 'guest') {
        const m = matchRoom(found, h.content);
        if (m) chosen = m;
      }
    let adults = people(text);
    if (!adults)
      for (const h of [...history].reverse())
        if (h.role === 'guest') {
          const a = people(h.content);
          if (a) {
            adults = a;
            break;
          }
        }
    const { inferDates } = await import('./agent.js');
    const dates = inferDates(text);
    const pickupPending = MARK.pickupAsk.test(lastAi) && !MARK.pickupNoted.test(lastAi);

    // 0. Khách muốn huỷ / đổi đặt phòng đã có → chuyển lễ tân xử lý (đổi sang ngày mới khi chưa chốt thì kiểm tra lại phòng ở bước 3).
    const lowText = text.normalize('NFC').toLowerCase(),
      marked = /[à-ỹđ]/i.test(text);
    const cancel = marked
      ? /(?<![\p{L}])(huỷ|hủy)(?![\p{L}])/u.test(lowText)
      : /\bhuy (dat|phong|booking|lich|don)\b|\bcancel\b/.test(t);
    const change = marked
      ? /(?<![\p{L}])(đổi|dời)\s+(ngày|lịch|phòng|đặt|sang|qua|booking)/u.test(lowText)
      : /\b(doi|reschedule|change)\b.*\b(ngay|lich|dat phong|booking|reservation|dates?)\b/.test(t);
    const policyQ = /chinh sach|policy|mat coc|hoan coc|hoan tien|refund|duoc hoan/.test(t);
    if (
      (cancel || change) &&
      !policyQ &&
      !(change && dates && doneIdx < 0) &&
      !(change && found.length && doneIdx < 0)
    ) {
      if (ctx.conversation_id) {
        const { executeTool } = await import('./agent.js');
        await executeTool(
          'handoff_to_human',
          { reason: cancel ? 'cancel_booking' : 'change_booking', summary: text },
          ctx,
        );
      }
      return reply(
        L(
          `Dạ em hiểu ạ 🙏 Em đã chuyển yêu cầu ${cancel ? 'huỷ' : 'đổi'} đặt phòng cho lễ tân xử lý ngay. Mình gửi giúp em mã đặt phòng (hoặc họ tên + số điện thoại lúc đặt) để lễ tân tra nhanh nhé.`,
          `Understood 🙏 I've passed your ${cancel ? 'cancellation' : 'change'} request to our receptionist. Could you send your booking code (or the name and phone number used to book) so they can find it quickly?`,
        ),
        { type: 'HANDOFF' },
      );
    }

    // 1. Vừa mời dịch vụ → chờ khách đồng ý hay từ chối; hỏi lại giá thì nhắc đúng giá dịch vụ đó.
    if (MARK.offer.test(lastAi)) {
      const pickup = /xe đón|pickup/i.test(lastAi);
      if (no)
        return reply(
          pickup
            ? L(
                'Dạ không sao ạ 😊 Từ sân bay mình có thể đi taxi, Grab hoặc xe buýt sân bay về homestay cũng tiện lắm. Khi nào cần xe, anh/chị cứ nhắn em một câu là em sắp xếp ngay nhé!',
                'No problem at all 😊 From the airport you can take a taxi, Grab or the airport bus — easy. If you need a car later, just message me!',
              )
            : L(
                'Dạ không sao ạ 😊 Khi nào cần anh/chị cứ nhắn em nhé!',
                'No problem 😊 Just message me whenever you need it!',
              ),
        );
      if (yes && !dates)
        return reply(
          pickup
            ? L(
                'Tuyệt quá ạ 🙌 Để em sắp xếp xe đón đúng giờ, anh/chị gửi giúp em: ngày đến, giờ hạ cánh (hoặc số hiệu chuyến bay) và số người đi cùng nhé ạ.',
                'Awesome 🙌 To arrange the pickup on time, please send me your arrival date, landing time (or flight number) and number of people.',
              )
            : L(
                'Dạ em ghi nhận rồi ạ 🙌 Anh/chị cần dùng vào thời gian nào để em chuẩn bị chu đáo ạ?',
                'Noted 🙌 When would you like to use it, so we can prepare?',
              ),
        );
      if (/bao nhieu|\bgia\b|tien|price|how much|cost/.test(t)) {
        const s = services.find((x) => (pickup ? /san bay|dua don|airport/.test(fold(x.name)) : true));
        if (s) {
          const pr = `${vnd(s.price)}${s.unit ? '/' + s.unit : ''}`;
          return reply(
            pickup
              ? L(
                  `Dạ xe đón sân bay bên em giá ${pr} ạ, đón tận nơi và đưa thẳng về homestay luôn 🚗 Anh/chị có muốn em đặt xe đón không ạ?`,
                  `Airport pickup is ${pr}, door to door straight to the homestay 🚗 Would you like me to book the pickup?`,
                )
              : L(
                  `Dạ dịch vụ này giá ${pr} ạ. Anh/chị có muốn em đặt dịch vụ này cho mình không ạ?`,
                  `It's ${pr}. Would you like me to book this service for you?`,
                ),
          );
        }
      }
    }
    // 2. Đang chờ giờ bay để đón.
    if (pickupPending && !no && /\d/.test(t))
      return reply(
        L(
          'Dạ em ghi nhận rồi ạ ✈️ Lễ tân bên em sẽ xác nhận xe và nhắn lại mình sớm nhé. Chúc anh/chị chuyến bay thật suôn sẻ! Mình đã có phòng bên em chưa ạ, để em kiểm tra luôn cho tiện?',
          'Got it ✈️ Our receptionist will confirm the car and message you soon. Have a smooth flight! Do you already have a room with us? I can check for you.',
        ),
      );

    // 3. Có ngày ở → kiểm tra phòng trống và báo luôn bằng chữ.
    if (dates && ctx.property?.id && !pickupPending) {
      const { executeTool } = await import('./agent.js');
      const n = adults || 2;
      const list = (await executeTool('check_available_rooms', { ...dates, adults: n }, ctx)) as any[];
      const span = `${dm(dates.check_in)} → ${dm(dates.check_out)}`;
      if (!list.length)
        return reply(
          L(
            `Dạ tiếc quá, ${span} cho ${n} người bên em kín phòng mất rồi 😢 Mình có linh hoạt ngày khác không ạ? Em kiểm tra lại ngay cho mình nhé.`,
            `So sorry, we're fully booked for ${span} for ${n} guests 😢 Are your dates flexible? I can check other days right away.`,
          ),
          { type: 'DISPLAY_ROOM_CARDS', data: list },
        );
      const nights = list[0].nights || 1;
      return reply(
        L(
          `Dạ ${span} (${nights} đêm) cho ${n} người${adults ? '' : ' (em tạm tính 2 người, mình đi mấy người thì báo em nhé)'}, bên em còn ạ:\n${list.map((r: any) => `• ${r.name}: ${vnd(r.total_price)}`).join('\n')}\nAnh/chị ưng phòng nào em giữ luôn cho mình nhé 😊`,
          `Great news — for ${span} (${nights} night${nights > 1 ? 's' : ''}) for ${n} guest${n > 1 ? 's' : ''}${adults ? '' : ' (I assumed 2, tell me if it differs)'} we still have:\n${list.map((r: any) => `• ${r.name}: ${vnd(r.total_price)}`).join('\n')}\nWhich room would you like? I'll hold it for you 😊`,
        ),
        { type: 'DISPLAY_ROOM_CARDS', data: list },
      );
    }

    // 4. Khách chọn phòng trong danh sách vừa báo → xác nhận và xin thông tin giữ phòng.
    const saved = ctx.conversation_id ? await getProfile(ctx.conversation_id) : null;
    const known = await knownFromChat(history, saved, rooms);
    const cur = [...history].map((h) => h.role).lastIndexOf('guest'),
      before = await knownFromChat(cur >= 0 ? history.slice(0, cur) : history, saved, rooms);
    const gaveInfo = (['full_name', 'phone', 'country'] as const).some((k) => known[k] && !before[k]);
    const pickedNow = found.length && doneIdx < 0 ? matchRoom(found, text) : undefined;
    const first = callName(known.full_name);
    const nextAsk = () =>
      !known.full_name && !known.phone
        ? L(
            'Để em giữ phòng, mình cho em xin họ tên và số điện thoại người nhận phòng nhé ạ.',
            'To hold the room, could I have the full name and phone number of the guest checking in?',
          )
        : !known.full_name
          ? L(
              'Mình cho em xin họ tên người nhận phòng nhé ạ.',
              'Could I have the full name of the guest checking in?',
            )
          : !known.phone
            ? L(
                `Cho em xin số điện thoại của anh/chị${first} để tiện liên lạc khi nhận phòng nhé ạ.`,
                `Could I have your phone number${first ? ',' + first : ''}, so we can reach you at check-in?`,
              )
            : !known.country
              ? L(
                  'Anh/chị là người Việt Nam hay quốc tịch khác ạ? Em hỏi để làm khai báo lưu trú thôi ạ.',
                  'What is your nationality? It is only for the residence registration.',
                )
              : '';
    const finish = () =>
      L(
        `Dạ em ghi nhận đủ thông tin rồi ạ 🎉 Lễ tân bên em sẽ gửi mã QR đặt cọc để giữ phòng cho anh/chị${first} ngay. Mình cần gì thêm cứ nhắn em nhé!`,
        `All set, thank you${first ? ',' + first : ''}! 🎉 Our receptionist will send you the deposit QR to secure your room shortly. Anything else, just message me!`,
      );
    if (pickedNow && search) {
      const ask = nextAsk();
      const span = `${dm(search.arguments.check_in)} → ${dm(search.arguments.check_out)}`,
        total = vnd((pickedNow as any).total_price);
      return reply(
        en
          ? `Lovely choice 🌿 ${pickedNow.name}, ${span}, total ${total}. ${ask || finish()}`
          : `${pick(['Dạ chốt', 'Dạ lựa chọn xinh lắm ạ 🌿 Em giữ', 'Dạ tuyệt ạ, em lên đơn'], seed)} ${pickedNow.name} ${span}, tổng ${total} nha. ${ask || finish()}`,
      );
    }

    // 5. Đang xin thông tin giữ phòng → ghi nhận và hỏi tiếp đúng thứ còn thiếu; hỏi xen ngang thì trả lời rồi quay lại.
    if (
      chosen &&
      doneIdx < 0 &&
      (MARK.askName.test(lastAi) || MARK.askPhone.test(lastAi) || MARK.askCountry.test(lastAi))
    ) {
      if (gaveInfo) {
        const ask = nextAsk();
        return reply(
          ask
            ? `${en ? pick(['Thank you!', 'Great, thanks.', 'Noted, thank you.'], seed) : pick(['Dạ em cảm ơn ạ.', 'Dạ vâng ạ.', 'Dạ em ghi lại rồi ạ.'], seed)} ${ask}`
            : finish(),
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

    // 6. Câu hỏi thông tin (có thể nhiều ý trong một tin).
    const info = await infoAnswer(text, ctx, rooms, en);
    if (info) return reply(info);

    // 7. Nói chuyện thường ngày.
    if (/cam on|thank|tks|thanks|thx/.test(t))
      return reply(
        doneIdx >= 0 || chosen
          ? L(
              'Dạ em cảm ơn anh/chị đã chọn bên em ạ 💛 Có gì cần cứ nhắn em, hẹn gặp mình ở homestay nhé!',
              'Thank you for choosing us 💛 See you at the homestay!',
            )
          : L(
              'Dạ không có gì ạ 😊 Mình cần em hỗ trợ thêm gì cứ nhắn em nhé!',
              "You're welcome 😊 Let me know if you need anything else!",
            ),
      );
    if (/tam biet|\bbye\b|hen gap|see you/.test(t))
      return reply(L('Dạ em chào anh/chị ạ, chúc mình một ngày thật vui 🌸', 'Bye! Have a wonderful day 🌸'));
    if (/^(ok|oke|okay|vang|da|uh|u|duoc|dc|sure|alright|got it)( a| nhe| nha| roi)?[\s.!]*$/.test(t))
      return reply(
        chosen && doneIdx < 0 && nextAsk()
          ? `${L('Dạ vâng ạ.', 'Sure.')} ${nextAsk()}`
          : L('Dạ vâng ạ 😊 Mình cần gì thêm cứ nhắn em nhé!', 'Sure 😊 Anything else, just let me know!'),
      );
    if (adults && people(text))
      return reply(
        L(
          `Dạ em ghi nhận ${adults} người ạ 😊 Anh/chị cho em xin ngày nhận phòng và ngày trả phòng (hoặc số đêm) để em kiểm tra phòng trống nhé.`,
          `${adults} guests, noted 😊 Please share your check-in and check-out dates (or number of nights) so I can check availability.`,
        ),
      );
    if (/dat phong|book|reserve|muon o|thue phong|o may dem|\bstay\b/.test(t))
      return reply(
        L(
          'Dạ vâng ạ, em hỗ trợ anh/chị đặt phòng ngay 😊 Anh/chị cho em ngày nhận phòng, ngày trả phòng và số khách nhé.',
          "Of course, I'd love to help you book 😊 Please share your check-in date, check-out date and number of guests.",
        ),
      );

    // 8. Chưa hiểu: hỏi lại nhẹ nhàng thay vì ép khách cho ngày ở.
    if (MARK.askDates.test(lastAi))
      return reply(
        L(
          'Dạ anh/chị cho em xin ngày nhận phòng và ngày trả phòng (ví dụ 20/12 đến 22/12) để em kiểm tra phòng trống nhé ạ 😊',
          'Could you share your check-in and check-out dates (e.g. 20/12 to 22/12) so I can check availability? 😊',
        ),
      );
    if (t.replace(/[^a-z]/g, '').length <= 4)
      return reply(
        L(
          'Dạ em đây ạ 😊 Mình cần em hỗ trợ gì cứ nhắn nhé — đặt phòng, xem giá hay đặt xe đón sân bay đều được ạ.',
          "I'm here 😊 How can I help — booking a room, prices or an airport pickup?",
        ),
      );
    return reply(
      en
        ? "Sorry, I didn't quite catch that 😅 Are you looking to book a room, check prices or ask about our services? I can also ask our receptionist to reply to you directly."
        : pick(
            [
              'Dạ em chưa hiểu rõ ý mình lắm 😅 Anh/chị cần em hỗ trợ đặt phòng, xem giá hay hỏi về dịch vụ của homestay ạ? Hoặc em nhờ lễ tân trả lời trực tiếp cho mình cũng được nhé.',
              'Dạ câu này em chưa nắm rõ lắm 😅 Mình nói thêm giúp em một chút nhé — anh/chị đang muốn đặt phòng, hỏi giá hay cần dịch vụ gì ạ? Em cũng có thể nhờ lễ tân trả lời trực tiếp.',
            ],
            seed,
          ),
    );
  }
}
