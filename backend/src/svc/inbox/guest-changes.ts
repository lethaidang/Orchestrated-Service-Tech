// "✦ Tích hợp" khi khách đã có đơn chưa trả tiền / đã giữ bàn: đọc tin khách nhắn SAU đó, tìm chỗ khách muốn đổi
// và (chỉ khi nhân viên bấm nút) sửa thẳng vào đơn / bàn. Không tự huỷ, không nhắn gì cho khách.
import { FnbError } from '../../shared/errors.js';
import {
  aiSection,
  dietNotes,
  expandShort,
  fold,
  guestSaysYes,
  inferDates,
  loadHistory,
} from '../ai/index.js';
import { bookingForEdit, changeBooking, updateBookingContact } from '../booking/index.js';
import { getProfile } from '../customer/index.js';
import {
  FULFILLMENTS,
  orderDraftFromText,
  orderForEdit,
  updateOrder,
  updateOrderContact,
  wantedFulfillment,
} from '../order/index.js';
import { checkOpen, getMenu, getShop, vnTime } from '../shop/index.js';
import {
  askMeteredModelJson,
  BOOKING_EXTRAS,
  chatTranscript,
  clockFromText,
  findAddress,
  futureDay,
  hasModelKey,
  isClock,
  keepSaid,
  ORDER_EXTRAS,
  saidClauses,
  splitDietNotes,
  todayLine,
  vnToday,
  type AiReading,
  type DraftItem,
} from './pipeline.js';

/** Kết quả báo cho panel: đã đổi những gì, chỗ nào chưa đổi được. */
export interface RecordEdit<T> {
  code: string;
  changes: string[];
  problems: string[];
  /** Đã ghi vào đơn / bàn. false: mới đọc được (tự chạy), chờ nhân viên bấm "Tích hợp". */
  applied: boolean;
  record: T | null;
}
export interface OrderEdit extends RecordEdit<any> {
  /** Đơn giao cần tính lại km và phí ship theo địa chỉ này (panel tra bản đồ). */
  locate: string | null;
}

/** Quán đọc lại / hỏi chốt: "Mình xác nhận giúp em nha?", "chị Trang chốt giúp em nha?", "em lên đơn nha". */
const ASKS_TO_CLOSE =
  /\b(xac nhan|chot|len don|dat don|giu ban|dat ban|confirm|place the order|book the table)\b|\b(dung (chua|khong)|vay dung)\b/;
/** Quán đang hỏi thông tin ("đặt bàn mấy người ạ", "cho em xin tên để lên đơn"): khách đáp "ok" chưa phải là chốt. */
const ASKS_INFO =
  /\b(may (nguoi|gio|phan|ban)|xin (dia chi|ho ten|ten|so|them)|bao nhieu|khi nao|ngay nao|luc nao|mon (gi|nao))\b/;
/** Nói trong lời quán là việc đã xong hoặc việc của nhân viên, không phải hỏi khách chốt. */
const ALREADY_DONE =
  /\b(da (giu ban|len don|dat ban|xac nhan|chot)|(nhan vien|quan|le tan|staff)( ben em)? se)\b/;
const CLEAR_YES = /\b(chot|xac nhan|dong y|len don|dat don|dat luon|giu ban|confirm\w*)\b/;
const THANKS = /^(da |vang |ok )*(cam on|thank\w*|tks|bye|tam biet)\b/;
/**
 * Khách vừa đồng ý chốt chưa: quán đọc lại / hỏi chốt rồi khách đáp "ok", "đúng rồi"; hoặc khách tự nói "chốt đơn".
 * Chỉ xét lượt nhắn cuối của khách. Khách hỏi thêm, còn phân vân, mới gửi tên / SĐT thì chưa phải.
 */
export function guestAgreed(history: any[]) {
  const turns = history.filter((t) => t.role !== 'tool' && String(t.content || '').trim());
  let end = turns.length;
  while (end && (turns[end - 1].role !== 'guest' || THANKS.test(expandShort(turns[end - 1].content)))) end--;
  let start = end;
  while (start && turns[start - 1].role === 'guest') start--;
  if (start === end) return false;
  const last = String(turns[end - 1].content);
  // "không cần gì thêm, chốt nha", "vậy thôi chốt": chữ "không", "thôi" ở đây không phải từ chối
  const said = expandShort(last)
    .replace(/\b(khong|ko) (can |con |co |lay |them )*(gi|nua)( (them|nua|het|khac))*\b/g, ' ')
    .replace(/\b(vay|the|nhieu do|bay nhieu|nhiu do) thoi\b/g, ' ')
    .replace(/^(.*\bchot\b.*)\bthoi\b/, '$1'); // "chốt 2 phở thôi"
  if (
    /\?/.test(last) ||
    /\b(khong|chua|bao nhieu|bao lau|may gio|the nao|o dau) *(a|em|shop|ban|vay|nhi)?$/.test(said)
  )
    return false;
  if (!guestSaysYes(said)) return false;
  // khách tự chốt, không cần quán hỏi trước ("giữ bàn cho mình 4 người" là mới đặt, chưa phải chốt)
  if (/\bchot\b/.test(said)) return true;
  const asked = turns
    .slice(0, start)
    .reverse()
    .findIndex((t) => t.role === 'guest');
  const shop = turns.slice(asked < 0 ? 0 : start - asked, start).map((t) => fold(t.content));
  const isAsked = shop.some(
    (text) => ASKS_TO_CLOSE.test(text) && !ALREADY_DONE.test(text) && !ASKS_INFO.test(text),
  );
  return isAsked && (CLEAR_YES.test(said) || said.split(/\s+/).length <= 8);
}

/** Tên, SĐT, địa chỉ khách nói lại SAU khi lễ tân tự gõ ô đó. */
export async function followGuestContact(conversationId: string, found: Record<string, any>) {
  const profile = await getProfile(conversationId);
  const out: { field: 'full_name' | 'phone' | 'address'; value: string }[] = [];
  for (const field of ['full_name', 'phone', 'address'] as const) {
    const value = found[field],
      current = String(profile?.[field] ?? '');
    if (!value || !current || profile.filled_by?.[field] !== 'staff' || value === current) continue;
    const mark = Number(profile.staff_read?.[field] ?? 0);
    const said = guestText(
      (await loadHistory(conversationId, null, 240)).filter((t: any) => Number(t.id) > mark),
    );
    if (!said) continue;
    if (field === 'phone') {
      if (said.replace(/[^\d\n]/g, '').includes(String(value).replace(/\D/g, '').slice(-9)))
        out.push({ field, value });
      continue;
    }
    // phần mới so với ô đang có phải nằm trong tin mới; cùng số nhà + tên đường thì chỉ là nhắc lại địa chỉ cũ
    const had = placeWords(current),
      saidWords = placeWords(said);
    const extra = placeWords(value).filter((x) => !had.includes(x));
    const isFix = /\b(nham|lon|doi|sua|moi dung|khong phai|wrong|change)\b/.test(fold(said));
    const isSamePlace =
      field === 'address' && had.join(' ').includes(placeWords(value).slice(0, 3).join(' '));
    if (extra.length && extra.every((x) => saidWords.includes(x)) && (isFix || !isSamePlace))
      out.push({ field, value });
  }
  return out;
}
/** "đường Lê Lợi, Quận 1" và "le loi q1" ra cùng một dãy chữ. */
const placeWords = (text: string) =>
  fold(text)
    .replace(/\bquan (\d)/g, 'q$1')
    .replace(/\bphuong (\d)/g, 'p$1')
    .split(/[^a-z0-9/]+/)
    .filter((x) => x && !/^(duong|so|quan|phuong|tp|anh|chi)$/.test(x));

/**
 * Bấm nút: đơn chưa trả tiền và bàn đang giữ mang đúng tên, SĐT ở tab Khách (tài xế, lễ tân gọi đúng số mới).
 * Trả về mã đơn đã trả tiền còn mang tên / SĐT cũ.
 */
export async function syncContact(conversationId: string, propertyId: string): Promise<string[]> {
  const p = await getProfile(conversationId);
  if (!p?.full_name || !p?.phone) return [];
  await updateBookingContact(propertyId, conversationId, p.full_name, p.phone);
  return updateOrderContact(propertyId, conversationId, p.full_name, p.phone);
}

const WAY: Record<string, string> = { delivery: 'giao tận nơi', takeaway: 'mang về', dine_in: 'ăn tại quán' };
const dayMonth = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
const clockAt = (at: Date) =>
  at.toLocaleTimeString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' });
/** Khách có nói bỏ / đổi / chỉ lấy không. Không nói mà AI trả thiếu món thì là AI sót, giữ món đó. */
const saysLess = (guest: string) =>
  /\b(bo|huy|khoi|khong|ko|k|hok|doi|thay|thoi|chi|bot|cancel|remove|without|instead|only|just|change|no)\b/.test(
    fold(guest.normalize('NFC').replace(/(?<!\p{L})bò(?!\p{L})/giu, ' ')),
  );
const guestText = (history: any[]) =>
  history
    .filter((t) => t.role === 'guest')
    .map((t) => String(t.content || ''))
    .join('\n');
/** Tin sau mốc đã đọc. null: khách chưa nhắn gì thêm. */
async function newMessages(conversationId: string, since: any, readId: number) {
  const history = (await loadHistory(conversationId, since, 240)).filter(
    (t: any) => t.role !== 'tool' && Number(t.id) > readId,
  );
  return history.some((t) => t.role === 'guest') ? history : null;
}
const lastId = (history: any[]) => Math.max(...history.map((t) => Number(t.id)));
const addNote = (old: string | null, extra: string | null) =>
  !extra || fold(old ?? '').includes(fold(extra))
    ? old
    : [old, extra].filter(Boolean).join(' · ').slice(0, 500);

function itemChanges(before: DraftItem[], after: DraftItem[]) {
  const out: string[] = [];
  const line = (list: DraftItem[], id: string) => list.find((x) => x.menu_item_id === id);
  for (const item of after) {
    const old = line(before, item.menu_item_id);
    if (!old) out.push(`thêm ${item.qty} ${item.name}${item.note ? ` (${item.note})` : ''}`);
    else {
      if (old.qty !== item.qty) out.push(`${item.name} ${old.qty} → ${item.qty} phần`);
      if (item.note && item.note !== old.note) out.push(`${item.name}: ${item.note}`);
    }
  }
  for (const item of before) if (!line(after, item.menu_item_id)) out.push(`bỏ ${item.name}`);
  return out;
}

/** Đọc tin mới, so với đơn đang có. null: không có đơn sửa được, hoặc khách không đổi gì. */
export async function readOrderChanges(
  conversationId: string,
  propertyId: string,
  orderId: string,
  hasBooking: boolean,
  reading: AiReading,
) {
  const order = await orderForEdit(propertyId, conversationId, orderId);
  if (!order) return null;
  const history = await newMessages(conversationId, order.created_at, order.chat_read_id);
  if (!history) return null;
  const guest = guestText(history);
  const menu = await getMenu(propertyId);
  const current: DraftItem[] = order.items;
  const wantedAt = order.wanted_at ? new Date(order.wanted_at) : null;
  const system =
    `Quán đã lên đơn cho khách. Đọc các tin nhắn MỚI sau khi lên đơn và cho biết ĐƠN SAU CÙNG khách muốn. ${todayLine()}
ĐƠN HIỆN TẠI:
${current.map((x) => `- ${x.qty} x ${x.name}${x.note ? ` (${x.note})` : ''}`).join('\n')}
Cách nhận: ${WAY[order.fulfillment]}. Giờ hẹn: ${wantedAt ? `${vnToday(wantedAt)} ${clockAt(wantedAt)}` : 'làm ngay'}.
Chỉ trả JSON: {"changed":…,"items":[{"name":…,"qty":…,"note":…}],"fulfillment":…,"date":…,"time":…,"note":…,"address":…,"cancel":…}.
- changed: true khi khách muốn thêm, bớt, bỏ, đổi món, đổi cách nhận, đổi giờ, đổi địa chỉ hoặc dặn thêm. Khách chỉ hỏi, cảm ơn, đồng ý, nhắc lại đúng đơn cũ, nói đã chuyển khoản, hoặc muốn đặt một đơn RIÊNG khác thì false.
- items: TOÀN BỘ món của đơn sau khi đổi, kể cả món khách không nhắc tới (giữ nguyên số lượng cũ). "thêm 1 trà đào" khi đơn đã có 1 trà đào thì thành 2. Tên chép đúng trong THỰC ĐƠN; món không có trong thực đơn hoặc chưa rõ món nào thì bỏ qua.
- items.note: yêu cầu riêng của đúng món đó (ít đá, không hành…); không đổi thì để như cũ, không có thì null.
- fulfillment ("delivery" / "takeaway" / "dine_in"), date (YYYY-MM-DD), time (HH:MM, 24 giờ), address (địa chỉ giao mới, đủ như khách nói): chỉ ghi khi khách ĐỔI trong tin mới, không đổi thì null.
- note: điều khách dặn THÊM cho cả đơn trong tin mới (dị ứng, muỗng đũa, gọi trước khi giao…), không có thì null.
- cancel: true chỉ khi khách muốn huỷ cả đơn.
${hasBooking ? 'Khách còn giữ bàn riêng: tin nói về bàn, giờ đến quán, số người thì không phải đổi đơn này.\n' : ''}Tuyệt đối không đoán.
` +
    aiSection('Đếm món khách đặt') +
    '\nTHỰC ĐƠN:\n' +
    menu.map((m: any) => '- ' + m.name).join('\n');
  const p = hasModelKey()
    ? await askMeteredModelJson(system, chatTranscript(history), conversationId, propertyId, 'cart_draft')
    : null;
  if (hasModelKey() && !p) reading.missed = true;

  let items = current;
  let fulfillment: string | null = null,
    date: string | null = null,
    time: string | null = null,
    note: string | null = null,
    address: string | null = null;
  let isCancel = false;
  if (p) {
    isCancel = p.cancel === true;
    if (p.changed === true && !isCancel) {
      const next: DraftItem[] = [];
      for (const x of Array.isArray(p.items) ? p.items : []) {
        const same = (m: any) => fold(m.name) === fold(String(x?.name || ''));
        const old = current.find(same),
          m = menu.find(same),
          id = old?.menu_item_id ?? m?.id,
          qty = Number(x?.qty);
        if (!id || !Number.isInteger(qty) || qty < 1 || qty > 99) continue;
        if (next.some((o) => o.menu_item_id === id)) continue;
        const itemNote = keepSaid(x?.note, `${guest}\n${old?.note ?? ''}`, 120) ?? old?.note;
        next.push({
          menu_item_id: id,
          name: old?.name ?? m!.name,
          price: old?.price ?? m!.price,
          qty,
          ...(itemNote && { note: itemNote }),
        });
      }
      if (next.length) {
        if (!saysLess(guest))
          for (const item of current)
            if (!next.some((o) => o.menu_item_id === item.menu_item_id)) next.push(item);
        items = next;
      }
      if ((FULFILLMENTS as readonly string[]).includes(p.fulfillment)) fulfillment = p.fulfillment;
      date = futureDay(p.date);
      time = isClock(p.time) ? p.time : null;
      note = keepSaid(p.note, guest);
      // địa chỉ phải có số hoặc chữ khách thật sự nói
      if (typeof p.address === 'string' && p.address.trim().length >= 6 && keepSaid(p.address, guest, 300))
        address = p.address.trim().slice(0, 300);
    }
  } else {
    // chưa có khoá AI / AI bận: đọc tin mới nối tiếp vào đơn đang có
    const said = history
      .filter((t) => t.role === 'guest' && !(/\?\s*$/.test(t.content) && !/\d/.test(t.content)))
      .map((t) => t.content);
    const list = current.map((x) => `${x.qty} ${x.name}`).join('\n');
    const read: DraftItem[] = orderDraftFromText([list, ...said].join('\n'), menu, expandShort).items;
    const notes = splitDietNotes(dietNotes(history), read);
    const next = read.map((x) => {
      const old = current.find((o) => o.menu_item_id === x.menu_item_id);
      const itemNote = notes.items[x.menu_item_id] ?? old?.note;
      return { ...x, ...(itemNote && { note: itemNote }) };
    });
    // món đã hết / đổi tên không đọc lại được từ thực đơn: giữ nguyên
    for (const item of current) if (!menu.some((m: any) => m.id === item.menu_item_id)) next.push(item);
    if (next.length) items = next;
    fulfillment = wantedFulfillment(guest);
    time = clockFromText(
      guest
        .split(/\n|[.!?]\s/)
        .filter((line) => /giao|ship|lay|mang ve/.test(fold(line)))
        .join('\n'),
    );
    note = [...notes.rest, ...saidClauses(guest, ORDER_EXTRAS)].join(' · ').slice(0, 300) || null;
    address = findAddress(history) ?? null;
  }
  if (fulfillment === order.fulfillment) fulfillment = null;
  if ((fulfillment ?? order.fulfillment) !== 'delivery') address = null;

  const changes = itemChanges(current, items);
  const problems: string[] = [];
  const update: any = {};
  if (changes.length) update.items = items;
  if (fulfillment) {
    update.fulfillment = fulfillment;
    changes.push(`đổi sang ${WAY[fulfillment]}`);
  }
  if (time || date) {
    const day = date ?? (wantedAt ? futureDay(vnToday(wantedAt)) : null) ?? vnToday(),
      clock = time ?? (wantedAt ? clockAt(wantedAt) : null);
    if (clock && !(wantedAt && vnToday(wantedAt) === day && clockAt(wantedAt) === clock))
      try {
        checkOpen(await getShop(propertyId), vnTime(day, clock), 'Giờ hẹn');
        Object.assign(update, { date: day, time: clock });
        changes.push(`hẹn ${clock} ngày ${dayMonth(day)}`);
      } catch (error) {
        if (!(error instanceof FnbError)) throw error;
        problems.push(`Khách muốn hẹn ${clock} ngày ${dayMonth(day)} nhưng chưa đổi được: ${error.message}`);
      }
  }
  const notes = addNote(order.notes, note);
  if (notes !== order.notes) {
    update.notes = notes;
    changes.push(`ghi chú “${note}”`);
  }
  if (isCancel) problems.push(`Khách muốn huỷ đơn ${order.code}. Đúng vậy thì bấm “Huỷ đơn” ở tab Món.`);
  if (address && fold(address) !== fold(order.address ?? '')) changes.push(`địa chỉ ${address}`);
  else address = null;
  if (!changes.length && !problems.length) return null;
  return {
    order,
    changes,
    problems,
    update,
    address,
    needsAddress: fulfillment === 'delivery' || address !== null,
    readId: lastId(history),
  };
}
type OrderPlan = NonNullable<Awaited<ReturnType<typeof readOrderChanges>>>;

/** profile: hồ sơ khách sau khi đã nhận địa chỉ mới (ô lễ tân tự gõ thì giữ). */
export async function applyOrderChanges(
  propertyId: string,
  plan: OrderPlan,
  profile: any,
  apply: boolean,
): Promise<OrderEdit> {
  const { order, problems } = plan;
  let { changes } = plan;
  let locate = plan.needsAddress ? (profile?.address ?? plan.address) : null;
  if (
    plan.address &&
    profile?.filled_by?.address === 'staff' &&
    fold(profile.address) !== fold(plan.address)
  ) {
    changes = changes.filter((x) => x !== `địa chỉ ${plan.address}`);
    problems.push(
      `Khách đưa địa chỉ mới “${plan.address}”, khác địa chỉ lễ tân đã nhập nên giữ nguyên. Đổi ở tab Giao hàng.`,
    );
    if (!plan.update.fulfillment) locate = null;
  }
  const base = { code: order.code, changes, problems, locate };
  if (!apply || !changes.length) return { ...base, applied: false, record: null };
  try {
    const record = await updateOrder(propertyId, order.id, { ...plan.update, chat_read_id: plan.readId });
    return { ...base, applied: true, record };
  } catch (error) {
    if (!(error instanceof FnbError)) throw error;
    problems.push(`Khách muốn ${changes.join(', ')} nhưng chưa sửa được đơn: ${error.message}`);
    return { ...base, changes: [], locate: null, applied: false, record: null };
  }
}

const MAYBE_BOOKING =
  /\b(ban|nguoi|ng|khach|doi|doi gio|sang|qua|gio|tre|som|them|bot|huy|ghe|sinh nhat|khu|phong|table|people|pax|late|early|change|move|cancel)\b|\d\s*(h|g|:)/;

export async function readBookingChanges(
  conversationId: string,
  propertyId: string,
  bookingId: string,
  hasOrder: boolean,
  reading: AiReading,
) {
  const booking = await bookingForEdit(propertyId, conversationId, bookingId);
  if (!booking) return null;
  const history = await newMessages(conversationId, booking.created_at, booking.chat_read_id);
  if (!history) return null;
  const guest = guestText(history);
  if (!MAYBE_BOOKING.test(fold(guest))) return null;
  const at = new Date(booking.booked_at);
  const day = vnToday(at),
    clock = clockAt(at);
  const system = `Khách đã giữ bàn ở quán. Đọc các tin nhắn MỚI sau khi giữ bàn và cho biết khách muốn ĐỔI gì ở lượt đặt bàn này. ${todayLine()}
BÀN ĐANG GIỮ: ngày ${day}, ${clock}, ${booking.party_size} người, khu ${booking.area || 'chưa chọn'}. Yêu cầu: ${booking.notes || 'không có'}.
Chỉ trả JSON: {"date":…,"time":…,"people":…,"area":…,"note":…,"cancel":…}. Ô nào khách không đổi thì null.
- date (YYYY-MM-DD), time (HH:MM, 24 giờ): ngày, giờ mới. "dời trễ 30 phút" thì cộng vào giờ đang giữ.
- people: TỔNG số người sau khi đổi ("thêm 2 người" thì cộng vào số đang giữ).
- area: khu mới khách muốn ngồi.
- note: yêu cầu khách nói THÊM trong tin mới (ghế em bé, sinh nhật…).
- cancel: true chỉ khi khách muốn huỷ bàn.
Khách chỉ hỏi, cảm ơn, nhắc lại đúng lượt đã đặt, hoặc muốn đặt THÊM một bàn khác thì mọi ô null.
${hasOrder ? 'Khách còn một đơn món riêng: tin nói về giờ giao, giờ lấy món, số phần thì không phải đổi bàn.\n' : ''}Tuyệt đối không đoán.`;
  const p = hasModelKey()
    ? await askMeteredModelJson(system, chatTranscript(history), conversationId, propertyId, 'booking_draft')
    : null;
  if (hasModelKey() && !p) reading.missed = true;
  let date: string | null, time: string | null, people: number, area: string | null, note: string | null;
  if (p) {
    date = futureDay(p.date);
    time = isClock(p.time) ? p.time : null;
    people = Number(p.people);
    area = keepSaid(p.area, guest, 60);
    note = keepSaid(p.note, guest);
  } else {
    // chưa có khoá AI / AI bận: chỉ đọc câu nói về bàn, giờ đến, số người
    const lines = guest
      .split(/\n|[.!?]\s/)
      .filter((line) => MAYBE_BOOKING.test(fold(line)) && !/giao|ship|lay mon|mang ve/.test(fold(line)))
      .join('\n');
    const said = fold(lines).match(/(them |bot )?(\d{1,2})\s*(?:nguoi|ng|khach|people|pax)\b/);
    const count = Number(said?.[2]);
    people = said?.[1] ? booking.party_size + (said[1] === 'them ' ? count : -count) : count;
    date = futureDay(inferDates(lines)?.check_in);
    time = clockFromText(lines);
    area = null;
    note = saidClauses(guest, BOOKING_EXTRAS).join(' · ').slice(0, 300) || null;
  }
  const changes: string[] = [],
    problems: string[] = [],
    update: any = {};
  if ((date && date !== day) || (time && time !== clock)) {
    Object.assign(update, { date: date ?? day, time: time ?? clock });
    changes.push(`giờ đến ${update.time} ngày ${dayMonth(update.date)}`);
  }
  if (Number.isInteger(people) && people >= 1 && people <= 50 && people !== booking.party_size) {
    update.party_size = people;
    changes.push(`${booking.party_size} → ${people} người`);
  }
  if (area && fold(area) !== fold(booking.area ?? '')) {
    update.area = area;
    changes.push(`khu ${area}`);
  }
  const notes = addNote(booking.notes, note);
  if (notes !== booking.notes) {
    update.notes = notes;
    changes.push(`yêu cầu “${note}”`);
  }
  if (p?.cancel === true)
    problems.push(`Khách muốn huỷ bàn ${booking.code}. Đúng vậy thì bấm “Khách huỷ” ở tab Đặt bàn.`);
  if (!changes.length && !problems.length) return null;
  return { booking, changes, problems, update, readId: lastId(history) };
}
type BookingPlan = NonNullable<Awaited<ReturnType<typeof readBookingChanges>>>;

export async function applyBookingChanges(
  propertyId: string,
  plan: BookingPlan,
  apply: boolean,
): Promise<RecordEdit<any>> {
  const { booking, changes, problems } = plan;
  const waiting = { code: booking.code, changes, problems, applied: false, record: null };
  if (!apply || !changes.length) return waiting;
  try {
    const record = await changeBooking(propertyId, booking.id, { ...plan.update, chat_read_id: plan.readId });
    if (record.table_code !== booking.table_code) changes.push(`chuyển sang bàn ${record.table_code}`);
    return { ...waiting, applied: true, record };
  } catch (error) {
    if (!(error instanceof FnbError)) throw error;
    return {
      ...waiting,
      changes: [],
      problems: [...problems, `Khách muốn ${changes.join(', ')} nhưng chưa đổi được bàn: ${error.message}`],
    };
  }
}
