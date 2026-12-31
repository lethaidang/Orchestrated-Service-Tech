// Inbox-service: chế độ "AI tự làm" (Cài đặt quán → tắt "Nhân viên tự bấm Tích hợp").
// Khách chốt: lưu thông tin khách, lên đơn (đơn giao tự tìm địa chỉ, tính phí ship), giữ bàn, gửi bill QR.
// Khách đổi ý: sửa đơn chưa trả tiền / bàn đang giữ rồi gửi lại bill. Khách báo đã chuyển khoản: đánh dấu đã thu tiền.
// Chỗ nào không chắc (AI bận, bản đồ không ra, hết bàn, khách muốn huỷ) thì không làm liều: trả null để AI trả lời
// như thường, hoặc báo nhân viên.
import {
  aiRulesFor,
  callGuest,
  conversationStillAiControlled,
  executeTool,
  expandShort,
  flagStaff,
  loadHistory,
  readBackText,
} from '../ai/index.js';
import { bookingsForConversation } from '../booking/index.js';
import { getProfile, guestLanguage, mergeProfile } from '../customer/index.js';
import {
  assignShipper,
  claimTransfer,
  getOrder,
  markOrder,
  markOrderPaid,
  ordersForConversation,
  orderDraftFromText,
  unbilledAiOrders,
  updateOrder,
} from '../order/index.js';
import { orderQr, paidMessage } from '../payment/index.js';
import { quoteSoon } from '../shipping/index.js';
import { getMenu, getProperty } from '../shop/index.js';
import { getConversationOf, postStaffMessage } from './conversation.js';
import {
  applyBookingChanges,
  applyOrderChanges,
  followGuestContact,
  guestAgreed,
  readBookingChanges,
  readOrderChanges,
} from './guest-changes.js';
import { storeMedia } from './media.js';
import {
  chatFacts,
  draftBooking,
  draftOrder,
  hasModelKey,
  sendStaffAttachment,
  type AiReading,
} from './pipeline.js';
import { translateToLanguage } from './translation.js';

export interface AutoReply {
  content: string;
  action: { type: string; data?: unknown };
  /** Đơn vừa sửa: bill cũ sai số tiền, phải gửi lại. */
  resendBill?: string;
}
const reply = (content: string, action: AutoReply['action'] = { type: 'NONE' }): AutoReply => ({
  content,
  action,
});

export const isAutoMode = async (propertyId: string) => !(await aiRulesFor(propertyId)).manual_integrate;

const money = (n: number) => n.toLocaleString('vi-VN') + 'đ';
const WAY: Record<string, string> = {
  delivery: 'giao tận nơi',
  takeaway: 'mang về',
  dine_in: 'ăn tại quán',
};
const vnClock = (at: string | Date) =>
  new Date(at).toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
  });
const vnDay = (at: string | Date) =>
  new Date(at).toLocaleDateString('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
  });
const dishes = (order: any) =>
  order.items.map((x: any) => `${x.qty} ${x.name}${x.note ? ` (${x.note})` : ''}`).join(', ');
const orderSummary = (order: any) =>
  [
    dishes(order),
    WAY[order.fulfillment] +
      (order.wanted_at ? ` lúc ${vnClock(order.wanted_at)} ${vnDay(order.wanted_at)}` : ''),
    order.fulfillment === 'delivery' && order.address && `tới ${order.address}`,
    order.fulfillment === 'delivery' && order.delivery_km != null && `phí ship ${money(order.delivery_fee)}`,
    (order.fulfillment !== 'delivery' || order.delivery_km != null) && `tổng ${money(order.total)}`,
  ]
    .filter(Boolean)
    .join(', ');
const bookingSummary = (b: any) =>
  `bàn ${b.party_size} người lúc ${vnClock(b.booked_at)} ngày ${vnDay(b.booked_at)}` +
  (b.area ? `, khu ${b.area}` : '') +
  (b.notes ? `, ${b.notes}` : '');

/** Bill gửi được chưa. Đơn giao chưa tính được phí ship, quán chưa có tài khoản ngân hàng… thì nhân viên kiểm tra. */
async function billProblem(propertyId: string, orderId: string) {
  try {
    return (await orderQr(propertyId, orderId)).checks
      .filter((check) => !check.ok)
      .map((check) => check.text)
      .join('; ');
  } catch (error: any) {
    return String(error?.message || 'chưa tạo được mã QR');
  }
}
async function afterOrder(propertyId: string, order: any, lead: string) {
  const problem = await billProblem(propertyId, order.id);
  return (
    `${lead}: ${orderSummary(order)}. ` +
    (problem
      ? `Quán kiểm tra ${/ship/i.test(problem) ? 'phí ship' : 'lại đơn'} rồi gửi mình bill kèm mã QR ngay ạ.`
      : 'Em gửi bill kèm mã QR ngay bên dưới, mình chuyển khoản xong nhắn em một tiếng nha.')
  );
}

const TRANSFERRED =
  /\b(da|vua|moi) (chuyen khoan|chuyen tien|thanh toan|tra tien|gui tien|chuyen( (roi|xong))?$)|\b(chuyen khoan|chuyen tien|thanh toan|chuyen)( (du|het|cho|quan|shop|em|anh|chi|ban|so|tien|don|\d\S*)){0,4} (roi|xong)\b|\b(paid|transferred|sent the money)\b/;
const NOT_YET =
  /\?|\b(chua|khong|loi|nham|sai|se|chut|lat|ti nua|khi nao|the nao|sao|mai|not|will|how|can i|later)\b|(roi|xong) (em |minh |anh |chi |toi )?(bao|nhan|goi)\b/;
/** Khách nói rõ là đã chuyển tiền (không phải hỏi, hẹn, hay báo lỗi). */
export const saysTransferred = (text: string) => TRANSFERRED.test(expandShort(text)) && !isUnsure(text);
const isUnsure = (text: string) => NOT_YET.test(expandShort(text) + (/\?/.test(text) ? '?' : ''));
/** Số tiền khách nói: "50k", "150.000". */
const amountsIn = (text: string) =>
  [...text.matchAll(/(\d{1,3}(?:[.,]\d{3})+)|(\d+)\s*(?:k|nghìn|ngàn)(?!\p{L})/giu)].map((m) =>
    m[1] ? Number(m[1].replace(/\D/g, '')) : Number(m[2]) * 1000,
  );

/**
 * Khách báo đã chuyển khoản đơn đã gửi QR: đánh dấu đã thu tiền như nhân viên bấm "Đã thu tiền".
 * Máy KHÔNG thấy tài khoản ngân hàng nên luôn nhắc nhân viên đối chiếu; khách hỏi, hẹn, báo lỗi hay nói số tiền khác
 * bill thì không tự thu (null: ghi mốc cho nhân viên kiểm tra như thường).
 */
export async function settleTransfer(
  propertyId: string,
  conversationId: string,
  said: string,
): Promise<AutoReply | null> {
  const order = (await ordersForConversation(conversationId, { limit: 5 })).find(
    (o) => o.payment_status !== 'paid' && o.status !== 'cancelled',
  );
  if (!order?.qr_sent_at || isUnsure(said)) return null;
  const amounts = amountsIn(said);
  if (amounts.length && !amounts.includes(order.total)) return null;
  await claimTransfer(propertyId, conversationId);
  const paid = await markOrderPaid(propertyId, order.id);
  if (!paid.newlyPaid) return null;
  const assigned = await assignShipper(propertyId, order.id);
  await flagStaff(
    conversationId,
    `AI đã tự đánh dấu thu ${money(order.total)} đơn ${order.code} theo lời khách: đối chiếu tiền về trong app ngân hàng.`,
  );
  return reply(
    paidMessage(
      order.code,
      order.guest_name,
      assigned?.shipper_name ? { name: assigned.shipper_name, phone: assigned.shipper_phone } : null,
    ),
  );
}

/** Thông tin đơn / bàn quán vừa đọc lại để hỏi xác nhận, nếu khách chỉ đáp đồng ý mà không đổi gì. */
function confirmedCall(history: any[], menu: any[]) {
  let start = history.length;
  while (start && history[start - 1].role !== 'guest') start--;
  const end = start;
  while (start && history[start - 1].role === 'guest') start--;
  const said = history
    .slice(start, end)
    .map((t) => String(t.content))
    .join('\n');
  const isPlainYes =
    !/\d/.test(said) &&
    !/\b(them|bot|bo|doi|sua|it|nhieu|ghi chu|luc|note|add|change|without)\b/.test(expandShort(said)) &&
    !orderDraftFromText(said, menu, expandShort).items.length;
  if (!isPlainYes) return null;
  for (let i = start - 1; i >= 0 && history[i].role !== 'guest'; i--) {
    const { role, tool_name: tool, tool_payload: payload, content } = history[i];
    if (role === 'tool' && String(content).startsWith('{"need_confirmation":true'))
      return { tool: String(tool), args: payload?.arguments };
  }
  return null;
}

/** Tiệc từ 15 người, đơn từ 15 phần: nhân viên xác nhận bếp làm kịp không (docs/AI-HOC.md), AI không tự chốt. */
const isBig = (args: any) =>
  Number(args.party_size) >= 15 ||
  (args.items ?? []).reduce((sum: number, x: any) => sum + (Number(x.qty) || 1), 0) >= 15;

/** Đọc cả đoạn chat rồi ghép thành lệnh lên đơn / giữ bàn. missing: phần khách chưa nói. */
async function readRequest(propertyId: string, conversationId: string, reading: AiReading) {
  const [facts, drafted, booking] = await Promise.all([
    chatFacts(conversationId, propertyId, reading),
    draftOrder(conversationId, propertyId, reading),
    draftBooking(conversationId, propertyId, reading),
  ]);
  if (Object.keys(facts).length) {
    const newer = (await followGuestContact(conversationId, facts)).map((x) => x.field);
    await mergeProfile(conversationId, propertyId, facts, 'ai', newer);
  }
  const profile = await getProfile(conversationId);
  const { cart, order } = drafted;
  const way = order?.fulfillment ?? null;
  const contact = { guest_name: profile?.full_name, guest_phone: profile?.phone };
  const noContact = [!contact.guest_name && 'họ tên', !contact.guest_phone && 'số điện thoại'].filter(
    Boolean,
  );
  if (booking && (!cart.length || !way || way === 'dine_in')) {
    const missing = [
      !booking.date && 'ngày đến',
      !booking.time && 'giờ đến',
      !booking.people && 'số người',
      ...noContact,
    ].filter(Boolean);
    return {
      tool: 'book_table',
      missing,
      args: {
        date: booking.date,
        time: booking.time,
        party_size: booking.people,
        ...contact,
        ...(booking.area && { area: booking.area }),
        ...(booking.note && { notes: booking.note }),
        ...(cart.length && { items: cart }),
      },
    };
  }
  if (!cart.length) return null;
  return {
    tool: 'create_order',
    missing: [
      !way && 'cách nhận món (mang về hay giao tận nơi)',
      way === 'delivery' && !profile?.address && 'địa chỉ giao hàng',
      ...noContact,
    ].filter(Boolean),
    args: {
      fulfillment: way,
      items: cart,
      ...contact,
      ...(way === 'delivery' && { address: profile?.address }),
      ...(order?.date && order.time && { date: order.date, time: order.time }),
      ...(order?.note && { notes: order.note }),
    },
  };
}

async function done(propertyId: string, tool: string, result: any): Promise<AutoReply | null> {
  if (!result || result.error || result.need_confirmation || !result.code) return null;
  const guest = callGuest(result.guest_name).full;
  if (tool === 'create_order')
    return reply(await afterOrder(propertyId, result, `Dạ em lên đơn ${result.code} cho ${guest} rồi ạ`), {
      type: 'ORDER',
      data: result,
    });
  const dishesText = result.preorder
    ? ` Món đặt trước: ${result.preorder.items.map((x: any) => `${x.qty} ${x.name}`).join(', ')}, ` +
      `tổng ${money(result.preorder.total)}. Em gửi bill kèm mã QR ngay bên dưới nha.`
    : ' Quán hẹn gặp mình nha.';
  return reply(
    `Dạ em giữ ${bookingSummary(result)} cho ${guest} rồi ạ, mã đặt bàn ${result.code}.${dishesText}`,
    {
      type: 'BOOKING',
      data: result,
    },
  );
}

/** Khách đã đồng ý: lên đơn / giữ bàn đúng bản vừa đọc lại; không có bản đó thì AI đọc cả đoạn chat. */
async function closeDeal(property: any, conversationId: string, history: any[], ctx: any) {
  const confirmed = confirmedCall(history, await getMenu(property.id));
  if (confirmed?.args)
    return isBig(confirmed.args)
      ? null
      : done(property.id, confirmed.tool, await executeTool(confirmed.tool, confirmed.args, ctx));
  const reading: AiReading = { missed: false };
  const request = await readRequest(property.id, conversationId, reading);
  if (!request || request.missing.length || isBig(request.args)) return null;
  // Không có AI đọc chat thì chỉ đọc theo quy tắc, dễ sót: đọc lại cho khách xác nhận thêm một lần rồi mới làm.
  if (reading.missed || !hasModelKey()) return askNext(property, conversationId, ctx);
  return done(property.id, request.tool, await executeTool(request.tool, request.args, ctx));
}

/** Khách đổi ý sau khi đã có đơn chưa trả tiền / bàn đang giữ. */
async function followChanges(property: any, conversationId: string): Promise<AutoReply | null> {
  const [orders, bookings] = await Promise.all([
    ordersForConversation(conversationId, { limit: 5 }),
    bookingsForConversation(conversationId),
  ]);
  const order = orders.find(
    (o) =>
      ['confirmed', 'preparing'].includes(o.status) && o.payment_status !== 'paid' && !o.transfer_claimed_at,
  );
  const booking = bookings.find((b: any) => b.status === 'booked');
  if ((!order && !booking) || !hasModelKey()) return null;
  const reading: AiReading = { missed: false };
  const [orderPlan, bookingPlan] = await Promise.all([
    order ? readOrderChanges(conversationId, property.id, order.id, !!booking, reading) : null,
    booking ? readBookingChanges(conversationId, property.id, booking.id, !!order, reading) : null,
  ]);
  // AI bận, hoặc khách muốn huỷ / đổi sang giờ quán không nhận: không tự sửa
  if (reading.missed || orderPlan?.problems.length || bookingPlan?.problems.length) return null;
  if (orderPlan?.changes.length) {
    if (orderPlan.address)
      await mergeProfile(conversationId, property.id, { address: orderPlan.address }, 'ai', ['address']);
    const edit = await applyOrderChanges(property.id, orderPlan, await getProfile(conversationId), true);
    if (!edit.applied) return null;
    let record = edit.record;
    if (edit.locate) {
      const quote = await quoteSoon(edit.locate);
      record = await updateOrder(property.id, record.id, {
        address: edit.locate,
        ...(quote?.fee != null ? { delivery_km: quote.km, delivery_fee: quote.fee } : { delivery_km: null }),
      });
    }
    return {
      ...reply(await afterOrder(property.id, record, `Dạ em đổi đơn ${record.code} rồi ạ`), {
        type: 'ORDER',
        data: record,
      }),
      resendBill: record.id,
    };
  }
  if (bookingPlan?.changes.length) {
    const edit = await applyBookingChanges(property.id, bookingPlan, true);
    if (edit.applied && edit.record)
      return reply(`Dạ em đổi lại ${bookingSummary(edit.record)} rồi ạ.`, {
        type: 'BOOKING',
        data: edit.record,
      });
  }
  return null;
}

/** Việc máy tự làm được ngay với tin này. null: để AI trả lời như thường. */
export async function autoReply(
  propertyId: string,
  conversationId: string,
  text: string,
  messageId: number | null,
): Promise<AutoReply | null> {
  const property = await getProperty(propertyId);
  const ctx = { property, conversation_id: conversationId, messageId };
  if (!property || !(await conversationStillAiControlled(ctx))) return null;
  const history = await loadHistory(conversationId, null, 240);
  const result =
    (saysTransferred(text) && (await settleTransfer(propertyId, conversationId, text))) ||
    (guestAgreed(history) && (await closeDeal(property, conversationId, history, ctx))) ||
    (await followChanges(property, conversationId));
  if (!result) return null;
  const language = await guestLanguage(conversationId);
  return language === 'vi'
    ? result
    : { ...result, content: (await translateToLanguage(result.content, language)) || result.content };
}

/**
 * Không có AI (hết lượt, quá tải): máy tự hỏi tiếp phần còn thiếu, đủ rồi thì đọc lại kèm tổng tiền và hỏi xác nhận.
 * null: khách chưa gọi món hay đặt bàn.
 */
export async function askNext(property: any, conversationId: string, ctx: any): Promise<AutoReply | null> {
  const request = await readRequest(property.id, conversationId, { missed: false, rulesOnly: true });
  if (!request || isBig(request.args)) return null;
  const isTable = request.tool === 'book_table';
  if (request.missing.length)
    return reply(
      `Dạ mình cho em xin ${request.missing.join(', ').replace(/, (?=[^,]*$)/, ' và ')} để em ${
        isTable ? 'giữ bàn' : 'lên đơn'
      } nha.`,
    );
  const asking = { ...ctx, property, conversation_id: conversationId, mustConfirm: true };
  const result: any = await executeTool(request.tool, request.args, asking);
  if (result?.need_confirmation) return reply(readBackText(request.tool, request.args, asking.readBack));
  if (isTable && /hết bàn/.test(String(result?.error)))
    return reply('Dạ giờ đó quán hết bàn phù hợp rồi ạ, mình chọn giờ khác giúp em nha.');
  return done(property.id, request.tool, result);
}

/** Lúc lên đơn bản đồ không trả lời: khách nhắn tiếp thì hỏi lại (đơn vừa lên xong thì vừa hỏi rồi). */
async function retryShipFee(propertyId: string, orderId: string) {
  const order = await getOrder(propertyId, orderId);
  if (order?.fulfillment !== 'delivery' || order.delivery_km != null || !order.address) return;
  if (Date.now() - new Date(order.updated_at).getTime() < 30_000) return;
  const quote = await quoteSoon(order.address);
  if (quote?.fee != null)
    await updateOrder(propertyId, orderId, { delivery_km: quote.km, delivery_fee: quote.fee });
}

/** Gửi bill QR của các đơn AI vừa lên (và đơn vừa sửa). Gọi sau khi câu trả lời đã gửi, để QR nằm ngay bên dưới. */
export async function sendAutoBills(propertyId: string, conversationId: string, resend?: string) {
  const conversation = await getConversationOf(propertyId, conversationId);
  if (conversation?.mode !== 'ai') return;
  const ids = new Set([...(await unbilledAiOrders(conversationId)), ...(resend ? [resend] : [])]);
  for (const id of ids) {
    await retryShipFee(propertyId, id);
    const problem = await billProblem(propertyId, id);
    if (problem) {
      await flagStaff(
        conversationId,
        `Chưa tự gửi được bill QR: ${problem}. Kiểm tra rồi bấm gửi bill ở tab Món.`,
      );
      continue;
    }
    const qr = await orderQr(propertyId, id);
    const { bill } = qr;
    const text = [
      `Dạ em gửi mình bill đơn ${qr.code} ạ:`,
      ...bill.items.map((x) => `- ${x.qty} ${x.name}: ${money(x.price * x.qty)}`),
      bill.delivery_fee ? `- Phí ship: ${money(bill.delivery_fee)}` : '',
      `Tổng thanh toán: ${money(bill.total)}`,
      `Nội dung chuyển khoản: ${qr.description}`,
    ]
      .filter(Boolean)
      .join('\n');
    if (conversation.channel === 'web') {
      const { qr_data_url, amount, description, bank } = qr;
      await postStaffMessage(
        conversation,
        text,
        [{ type: 'payment', action: 'DISPLAY_PAYMENT', qr_data_url, amount, description, bank }],
        'ai',
      );
      await markOrder(propertyId, id, 'qr_sent');
      continue;
    }
    const image = Buffer.from(qr.qr_data_url.split(',')[1]!, 'base64');
    const media = await storeMedia(propertyId, conversationId, image, 'image/png', `qr-${qr.code}.png`);
    await sendStaffAttachment(
      conversation,
      media,
      `${text}\nTài khoản: ${[qr.bank.name, qr.bank.account, qr.bank.holder].filter(Boolean).join(' · ')}`,
      { orderId: id, status: 'qr_sent' },
      // tin còn trong hàng đợi mà khách nhắn tiếp: cùng khoá thì không gửi bill thứ hai; đơn vừa sửa thì gửi bản mới
      `auto-bill:${id}:${qr.amount}${id === resend ? `:${Date.now()}` : ''}`,
      'ai',
    );
  }
}
