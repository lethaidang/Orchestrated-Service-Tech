// Payment-service: QR thanh toán, gửi bill / QR cho khách (chỉ khi nhân viên bấm), đánh dấu đã nhận tiền.
import type { FastifyInstance } from 'fastify';
import { staffOnly as staff, run } from '../../shared/http.js';
import { FnbError } from '../../shared/errors.js';
import { orderQr } from './payment.js';
import { getOrder, markOrder } from '../order/index.js';
import {
  getConversationOf,
  sendOutbound,
  sendStaffAttachment,
  storeMedia,
  postStaffMessage,
} from '../inbox/index.js';

export const BILL_CAPTION =
  'Dạ em gửi anh/chị mã QR kèm theo bill ở bên dưới, anh/chị xem xét rồi thanh toán giúp em ạ.';
// Tin nhắn gửi khách khi nhân viên bấm "Đã nhận tiền"
export const PAID_MESSAGE =
  'Dạ em đã nhận được khoản thanh toán của mình rồi nha.\nHiện chúng em đã lên món cho mình nha, anh/chị vui lòng đợi để gửi món đến mình ạ.';

export async function registerPaymentRoutes(app: FastifyInstance, property: any) {
  const conv = (id: string) => getConversationOf(property.id, id);
  // Nhân viên bấm "Đã nhận tiền" → đánh dấu đã thanh toán và nhắn khách đơn đã lên thành công (chỉ lần đầu, bấm lại không nhắn trùng).
  app.post('/api/v1/inbox/orders/:id/paid', async (r: any, p) => {
    if (!staff(r, p)) return;
    return run(p, async () => {
      const before = await getOrder(property.id, r.params.id);
      const order = await markOrder(property.id, r.params.id, 'paid');
      const c =
        before && before.payment_status !== 'paid' && order.conversation_id
          ? await conv(order.conversation_id)
          : null;
      if (c) await sendOutbound(c, PAID_MESSAGE, 'staff', null);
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
      const media = await storeMedia(
        property.id,
        c.id,
        data,
        mime,
        `bill-${o.code}.${mime === 'image/png' ? 'png' : 'jpg'}`,
      );
      const message = await sendStaffAttachment(c, media, BILL_CAPTION);
      if (message.delivery_status === 'failed')
        throw new FnbError('Gửi bill cho khách không thành công: ' + (message.error || 'lỗi kênh'), 502);
      const order = await markOrder(property.id, o.id, 'qr_sent');
      return { message, order };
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
        message = await sendOutbound(
          c,
          `${text} ${qr.bank.name || ''} ${qr.bank.account || ''} ${qr.bank.holder || ''}`.trim(),
          'staff',
          null,
        );
      const order = await markOrder(property.id, qr.order_id, 'qr_sent');
      return { message, order };
    });
  });
}
