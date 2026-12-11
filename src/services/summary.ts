import { query } from '../db.js';
import { broadcast } from '../channels/events.js';
import { getProfile, missingProfile } from './profile.js';

export type SummaryDetail = { label: string; value: string };
export type ConversationSummary = {
  conversation_id: string;
  headline: string;
  intent: string;
  details: SummaryDetail[];
  questions: string[];
  concerns: string[];
  next_action: string;
  sentiment: 'positive' | 'neutral' | 'negative';
  source: string;
  updated_at: string;
};

const intentLabels = ['Đặt bàn', 'Hỏi thực đơn / giá', 'Hỏi thông tin', 'Đổi/huỷ đặt bàn', 'Khiếu nại', 'Khác'];
const formatDate = (v: any) => {
  if (!v) return '';
  const d = String(v).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return d ? `${d[3]}/${d[2]}/${d[1]}` : new Date(v).toLocaleDateString('en-GB', { timeZone: 'UTC' });
};
const has = (s: string, re: RegExp) => re.test(s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase());
const fold = (s: any) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();
const money = (v: any, currency = 'VND') => {
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  return currency === 'VND' ? `${n.toLocaleString('vi-VN')}đ` : `${n.toLocaleString('en-US')} ${currency}`;
};
export type SummaryContext = { services?: any[]; property?: any; rooms?: any[] };
const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export async function answerHint(question: string, ctx: SummaryContext = {}): Promise<string> {
  const q = fold(question);
  const cur = ctx.property?.currency || 'VND';
  const rooms = ctx.rooms || [];
  const p = ctx.property || {};
  const hhmm = (t: any) => String(t).slice(0, 5);

  if (/giam gia|khuyen mai|discount|bot gia|uu dai|voucher|sale/.test(q)) {
    return 'Trả lời: bảng giá thực đơn và gói bàn được niêm yết cố định; mời khách cho ngày giờ và số khách để giữ bàn.';
  }
  if (/thuc don|menu|set menu|wagyu|hai san|chay|sinh nhat/.test(q) && (ctx.services || []).length) {
    return `Trả lời: giới thiệu các gói hiện có (${(ctx.services || []).map((s) => `${s.name} ${money(s.price, cur)}`).join('; ')}) và hỏi khách có muốn đặt kèm bàn không.`;
  }
  if (/con ban|het ban|ban trong|available|co ban|con cho|dat duoc/.test(q)) {
    const { inferDates } = await import('./agent.js');
    const dates = inferDates(question);
    if (dates && p.id) {
      const { matchRoom } = await import('./extract.js');
      const n = Number((question.match(/(\d+)\s*(?:người|nguoi|khách|khach|pax)/i) || [])[1]) || 2;
      const { checkAvailableRooms } = await import('./availability.js');
      try {
        const list: any[] = (await checkAvailableRooms(p.id, dates.check_in, dates.check_out, n, 0)) as any[];
        const want = matchRoom(rooms as any, question);
        const day = dm(dates.check_in);
        if (want) {
          const hit = list.find((r) => (r.room_type_id || r.id) === want.room_type_id || r.name === want.name);
          if (hit) return `Trả lời: ${hit.name} còn bàn ngày ${day} cho ${n} khách, gói ${money(hit.total_price, cur)}; mời khách chốt bàn.`;
          return list.length
            ? `Trả lời: ${want.name} đã kín ngày ${day}; gợi ý khu vực còn bàn: ${list.map((r) => `${r.name} ${money(r.total_price, cur)}`).join(', ')}.`
            : `Trả lời: ngày ${day} đã kín bàn; hỏi khách có đổi khung giờ/ngày khác không.`;
        }
        return list.length
          ? `Trả lời: ngày ${day} cho ${n} khách còn ${list.map((r) => `${r.name} ${money(r.total_price, cur)}`).join(', ')}; mời khách chọn khu vực.`
          : `Trả lời: ngày ${day} đã kín bàn; hỏi khách có linh hoạt khung giờ/ngày khác không.`;
      } catch {}
    }
    return 'Cần ngày dùng bữa, khung giờ và số khách để kiểm tra bàn trống.';
  }
  if (/gio mo cua|may gio|open|close/.test(q) && p.check_in_time) {
    return `Trả lời: mở cửa từ ${hhmm(p.check_in_time)} đến ${hhmm(p.check_out_time || '22:30')} hằng ngày.`;
  }
  if (/\b(dia chi|o dau|cho nao|address|where|location|chi duong)\b/.test(q) && p.address) {
    return `Trả lời: địa chỉ nhà hàng tại ${p.address}.`;
  }
  return 'Kiểm tra với quản lý nhà hàng nếu cần xác nhận yêu cầu đặc biệt rồi trả lời trực tiếp cho thực khách.';
}

async function ruleSummary(id: string, messages: any[], profile: any, reservation: any, ctx: SummaryContext = {}) {
  const guests = messages.filter((m) => m.role === 'guest');
  const text = guests.map((m) => String(m.content || '')).join('\n');
  const last = guests.at(-1)?.content || '';
  const norm = fold(text);
  let intent = 'Khác';
  if (has(norm, /\b(cancel|cancellation|change|reschedule|huy|doi lich|doi gio|doi ngay)\b/)) intent = 'Đổi/huỷ đặt bàn';
  else if (has(norm, /\b(complaint|problem|issue|khieu nai|khong hai long)\b/)) intent = 'Khiếu nại';
  else if (has(norm, /\b(price|cost|how much|gia|bao nhieu|menu|thuc don)\b/)) intent = 'Hỏi thực đơn / giá';
  else if (has(norm, /\b(book|booking|reserve|reservation|dat ban|muon dat|giu ban|coc|deposit)\b/)) intent = 'Đặt bàn';
  else if (guests.length) intent = 'Hỏi thông tin';

  const details: SummaryDetail[] = [];
  if (profile?.full_name) details.push({ label: 'Thực khách', value: String(profile.full_name) });
  if (profile?.phone) details.push({ label: 'Số điện thoại', value: String(profile.phone) });
  if (profile?.dining_time) details.push({ label: 'Giờ dùng bữa', value: String(profile.dining_time) });
  if (profile?.special_requests) details.push({ label: 'Yêu cầu đặc biệt', value: String(profile.special_requests) });
  if (reservation) {
    details.push({ label: 'Mã đặt bàn', value: String(reservation.code) });
    details.push({ label: 'Ngày dùng bữa', value: formatDate(reservation.check_in) });
  }

  const outbound = messages.filter((m) => m.role === 'ai' || m.role === 'staff');
  const questions = [...new Set(guests.filter((m) => /[?？]/.test(String(m.content || ''))).map((m) => String(m.content).trim()).filter(Boolean))].slice(-5);
  const concerns: string[] = [];
  if (has(norm, /\b(angry|upset|bad|terrible|complaint|frustrated|huy|hoan tien|khong hai long|khieu nai)\b/)) {
    concerns.push('Thực khách có thể đang cần hỗ trợ đặc biệt.');
  }

  const missing = missingProfile(profile);
  let next_action = 'Trả lời câu hỏi gần nhất của thực khách.';
  const depositDue =
    outbound.some((m) => /sẽ gửi.*QR đặt cọc|send you the deposit QR/i.test(String(m.content || ''))) &&
    !outbound.some((m) => /Em gửi mã QR đặt cọc|Here is the table deposit QR/i.test(String(m.content || '')));

  if (depositDue) {
    next_action = 'Thực khách đã chốt bàn: tạo phiếu xác nhận và gửi QR đặt cọc giữ bàn.';
  } else if (questions.length) {
    next_action = await answerHint(questions.at(-1)!, ctx);
  } else if (missing.includes('full_name')) {
    next_action = 'Hỏi tên người đặt bàn.';
  } else if (missing.includes('phone')) {
    next_action = 'Xin số điện thoại để xác nhận giữ bàn.';
  } else if (!reservation) {
    next_action = 'Xác nhận ngày giờ dùng bữa, khu vực bàn và giữ bàn.';
  }

  let headline = 'Thực khách đang trao đổi về đặt bàn.';
  if (intent === 'Đặt bàn') headline = 'Thực khách muốn đặt bàn và đang trao đổi chi tiết dùng bữa.';
  else if (intent === 'Hỏi thực đơn / giá') headline = 'Thực khách đang hỏi thực đơn set menu và mức giá.';
  else if (intent === 'Đổi/huỷ đặt bàn') headline = 'Thực khách muốn thay đổi hoặc huỷ đơn đặt bàn.';
  else if (intent === 'Khiếu nại') headline = 'Thực khách cần hỗ trợ về trải nghiệm tại nhà hàng.';
  else if (guests.length) headline = `Thực khách nhắn: ${String(last).replace(/[?？]+$/, '').slice(0, 100)}.`;

  const sentiment = has(norm, /\b(angry|upset|bad|terrible|complaint|frustrated|buc|te|khong hai long)\b/)
    ? 'negative'
    : has(norm, /\b(thank|thanks|great|good|love|cam on|tot|tuyet|ngon)\b/)
      ? 'positive'
      : 'neutral';

  return {
    conversation_id: id,
    headline,
    intent: intentLabels.includes(intent) ? intent : 'Khác',
    details,
    questions,
    concerns,
    next_action,
    sentiment,
    source: 'rules',
  };
}

export async function refreshSummary(conversationId: string) {
  const messages = (
    await query<any>("select role,content,created_at from public.messages where conversation_id=$1 and role in ('guest','ai','staff') order by created_at,id", [
      conversationId,
    ])
  ).rows;
  const profile = await getProfile(conversationId);
  const reservation = (
    await query<any>('select r.code,r.status,r.check_in,r.check_out,r.dining_time,r.total,p.currency from public.reservations r join public.properties p on p.id=r.property_id where r.conversation_id=$1 order by r.created_at desc limit 1', [
      conversationId,
    ])
  ).rows[0];
  const property = (
    await query<any>('select p.id,p.name,p.address,p.currency,p.check_in_time,p.check_out_time from public.properties p join public.conversations c on c.property_id=p.id where c.id=$1', [
      conversationId,
    ])
  ).rows[0];
  const services = property ? (await query<any>('select name,price,unit from public.services where property_id=$1 and is_active', [property.id])).rows : [];
  const rooms = property ? (await query<any>('select id room_type_id,name,max_adults,base_price,tags,pets_allowed from public.room_types where property_id=$1 and is_active order by base_price', [property.id])).rows : [];
  const ctx: SummaryContext = { services, property, rooms };
  const summary = await ruleSummary(conversationId, messages, profile, reservation, ctx);
  const saved = (
    await query<any>(
      `insert into public.conversation_summaries(conversation_id,headline,intent,details,questions,concerns,next_action,sentiment,source,updated_at) values($1,$2,$3,$4::jsonb,$5::jsonb,$6::jsonb,$7,$8,$9,now()) on conflict(conversation_id) do update set headline=excluded.headline,intent=excluded.intent,details=excluded.details,questions=excluded.questions,concerns=excluded.concerns,next_action=excluded.next_action,sentiment=excluded.sentiment,source=excluded.source,updated_at=now() returning *`,
      [
        conversationId,
        summary.headline,
        summary.intent,
        JSON.stringify(summary.details),
        JSON.stringify(summary.questions),
        JSON.stringify(summary.concerns),
        summary.next_action,
        summary.sentiment,
        summary.source,
      ]
    )
  ).rows[0];
  const payload = { ...saved, details: saved.details, questions: saved.questions, concerns: saved.concerns };
  broadcast('summary.updated', payload);
  return payload as ConversationSummary;
}

export async function getSummary(conversationId: string) {
  return (await query<any>('select * from public.conversation_summaries where conversation_id=$1', [conversationId])).rows[0] || null;
}
