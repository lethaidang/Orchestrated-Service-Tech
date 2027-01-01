// Payment-service: QR thanh toán, gửi bill / QR cho khách (chỉ khi nhân viên bấm), đánh dấu đã nhận tiền.
import { createHash } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { query, withConversationLock } from '../../db.js';
import { staffOnly as staff, run } from '../../shared/http.js';
import { FnbError } from '../../shared/errors.js';
import { orderQr } from './payment.js';
import { assignShipper, getOrder, markOrder, markOrderPaid } from '../order/index.js';
import {
  getConversationOf,
  sendOutbound,
  sendStaffAttachment,
  storeMedia,
  postStaffMessage,
} from '../inbox/index.js';
import { callGuest } from '../ai/index.js';

export const BILL_CAPTION = 'Dạ em gửi mình mã QR kèm bill ở bên dưới, mình xem rồi thanh toán giúp em ạ.';
// Tin nhắn gửi khách khi nhân viên bấm "Đã nhận tiền"
export const paidMessage = (code: string, name?: string, shipper?: { name: string; phone: string } | null) =>
  `Dạ em đã nhận được thanh toán của ${callGuest(name).full} rồi ạ. Mã đơn của ${callGuest(name).short} là ${code}, quán đang lên món ngay ạ.` +
  (shipper ? ` Shipper ${shipper.name} (${shipper.phone}) sẽ giao đơn cho ${callGuest(name).short} ạ.` : '');

export async function registerPaymentRoutes(app: FastifyInstance, property: any) {
  const conv = (id: string) => getConversationOf(property.id, id);
  // Nhân viên bấm "Đã nhận tiền" → đánh dấu đã thanh toán và nhắn khách đơn đã lên thành công (chỉ lần đầu, bấm lại không nhắn trùng).
  // Đơn giao hàng: tự chọn shipper quen của quán (nếu quán đã lưu danh sách) và báo luôn cho khách trong cùng tin.
  app.post('/api/v1/inbox/orders/:id/paid', async (r: any, p) => {
    if (!staff(r, p)) return;
    return run(p, async () => {
      const result = await markOrderPaid(property.id, r.params.id);
      const assigned = result.newlyPaid ? await assignShipper(property.id, result.order.id) : null;
      const order = assigned ?? result.order;
      const c = result.newlyPaid && order.conversation_id ? await conv(order.conversation_id) : null;
      const shipper = assigned ? { name: assigned.shipper_name, phone: assigned.shipper_phone } : null;
      if (c)
        await withConversationLock(c.id, () =>
          sendOutbound(c, paidMessage(order.code, order.guest_name, shipper), 'staff', null),
        );
      return order;
    });
  });
  app.get('/api/v1/inbox/orders/:id/qr', async (r: any, p) => {
    if (!staff(r, p)) return;
    return run(p, () => orderQr(property.id, r.params.id));
  });

  // Gửi ảnh bill (QR + chi tiết đơn, panel vẽ sẵn để nhân viên xem trước) cho khách — chỉ khi nhân viên bấm "Gửi khách".
  app.post('/api/v1/inbox/orders/:id/send-bill', async (r: any, p) => {
    if (!staff(r, p)) return;
    return run(p, async () => {
      const mime = String(r.headers['content-type'] || '')
          .split(';')[0]
          .trim()
          .toLowerCase(),
        data = Buffer.isBuffer(r.body) ? r.body : Buffer.alloc(0);
      if (!['image/png', 'image/jpeg'].includes(mime) || !data.length || data.length > 8 * 1024 * 1024)
        throw new FnbError('Ảnh bill không hợp lệ (PNG/JPEG, tối đa 8 MB).', 415);
      const o = await getOrder(property.id, r.params.id);
      if (!o) throw new FnbError('Không tìm thấy đơn.', 404);
      const c = o.conversation_id ? await conv(o.conversation_id) : null;
      if (!c) throw new FnbError('Đơn không gắn với cuộc chat nào.', 409);
      const billKey = `payment-bill:${property.id}:${o.id}:${createHash('sha256').update(data).digest('hex')}`;
      const prior = (
        await query<any>(
          `select id,conversation_id,role,content,direction,external_message_id,delivery_status,error,attachments,sender_name,reply_to_message_id,created_at
           from svc_inbox.messages where conversation_id=$1 and (outbound_idempotency_key=$2 or outbound_idempotency_key like $2 || ':%')
           order by id desc limit 1`,
          [c.id, billKey],
        )
      ).rows[0];
      // Bill này còn đang gửi (bấm đúp): không gửi thêm. Đã gửi xong mà bấm "Gửi lại" thì gửi tin mới.
      if (prior && ['queued', 'sending'].includes(prior.delivery_status))
        return { message: prior, order: await getOrder(property.id, o.id), delivery_pending: true };
      const media = await storeMedia(
        property.id,
        c.id,
        data,
        mime,
        `bill-${o.code}.${mime === 'image/png' ? 'png' : 'jpg'}`,
      );
      const message = await withConversationLock(c.id, () =>
        sendStaffAttachment(
          c,
          media,
          BILL_CAPTION,
          { orderId: o.id, status: 'qr_sent' },
          prior ? `${billKey}:${prior.id}` : billKey,
        ),
      );
      if (message.delivery_status === 'failed')
        throw new FnbError('Gửi bill cho khách không thành công: ' + (message.error || 'lỗi kênh'), 502);
      return { message, order: await getOrder(property.id, o.id), delivery_pending: true };
    });
  });

  // Gửi QR thanh toán cho khách — chỉ khi nhân viên bấm (quy tắc chủ nhà)
  app.post('/api/v1/inbox/orders/:id/send-qr', async (r: any, p) => {
    if (!staff(r, p)) return;
    return run(p, async () => {
      const qr = await orderQr(property.id, r.params.id);
      const o = await getOrder(property.id, qr.order_id);
      const c = o?.conversation_id ? await conv(o.conversation_id) : null;
      if (!c) throw new FnbError('Đơn không gắn với cuộc chat nào.', 409);
      const amount = qr.amount.toLocaleString('vi-VN') + ' ₫';
      const text = `Dạ em gửi mã QR thanh toán đơn ${qr.code}: ${amount}. Nội dung chuyển khoản: ${qr.description}. Quán xác nhận ngay khi nhận được tiền ạ.`;
      let message;
      if (c.channel === 'web') {
        const att = [
          {
            type: 'payment',
            action: 'DISPLAY_PAYMENT',
            qr_data_url: qr.qr_data_url,
            amount: qr.amount,
            description: qr.description,
            bank: qr.bank,
          },
        ];
        message = await postStaffMessage(c, text, att);
      } else
        message = await withConversationLock(c.id, () =>
          sendOutbound(
            c,
            `${text} ${qr.bank.name || ''} ${qr.bank.account || ''} ${qr.bank.holder || ''}`.trim(),
            'staff',
            null,
            `payment-qr:${property.id}:${qr.order_id}`,
            { orderId: qr.order_id, status: 'qr_sent' },
          ),
        );
      const order =
        c.channel === 'web'
          ? await markOrder(property.id, qr.order_id, 'qr_sent')
          : await getOrder(property.id, qr.order_id);
      return { message, order, delivery_pending: c.channel !== 'web' };
    });
  });
}
