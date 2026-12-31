// Order-service: API lên đơn và sửa đơn (trạng thái, món, địa chỉ, shipper, tiền ship), chỉ nhân viên.
import type { FastifyInstance } from 'fastify';
import { staffOnly as staff, run } from '../../shared/http.js';
import { createOrder, getOrder, listOrders, updateOrder } from './order.js';
import { bookCourier, cancelCourier, quoteCourier, refreshCourier } from './courier.js';
import { getConversationOf, isAutoMode, sendAutoBills, sendOutbound } from '../inbox/index.js';
import { callGuest } from '../ai/index.js';

export const doneMessage = (o: { code: string; fulfillment: string; guest_name?: string }) =>
  (o.fulfillment === 'delivery'
    ? `Dạ đơn ${o.code} đã giao thành công rồi ạ.`
    : `Dạ đơn ${o.code} đã hoàn tất rồi ạ.`) +
  ` Chúc ${callGuest(o.guest_name).full} ăn ngon miệng, cảm ơn ${callGuest(o.guest_name).short} rất nhiều vì đã đặt món ở quán ạ!`;

export async function registerOrderRoutes(app: FastifyInstance, property: any) {
  const conv = (id: string) => getConversationOf(property.id, id);
  app.post('/api/v1/inbox/conversations/:id/orders', async (r: any, p) => {
    if (!staff(r, p)) return;
    const c = await conv(r.params.id);
    if (!c) return p.code(404).send({ error: 'Conversation not found' });
    return run(p, async () =>
      p
        .code(201)
        .send(
          await createOrder(
            property.id,
            { ...(r.body || {}), conversation_id: c.id, source: 'staff' },
            { delivery_fee: r.body?.delivery_fee, delivery_km: r.body?.delivery_km },
          ),
        ),
    );
  });
  app.get('/api/v1/inbox/orders', async (r: any, p) => {
    if (!staff(r, p)) return;
    return run(p, () => listOrders(property.id, String(r.query?.from || ''), String(r.query?.to || '')));
  });
  app.patch('/api/v1/inbox/orders/:id', async (r: any, p) => {
    if (!staff(r, p)) return;
    return run(p, async () => {
      const before = await getOrder(property.id, r.params.id);
      const o = await updateOrder(property.id, r.params.id, r.body || {});
      const c =
        before && before.status !== 'completed' && o.status === 'completed' && o.conversation_id
          ? await conv(o.conversation_id)
          : null;
      if (c) await sendOutbound(c, doneMessage(o), 'staff', null);
      // Đơn giao AI tự lên đang chờ phí ship: panel hoặc nhân viên vừa tìm ra địa chỉ thì gửi bill QR luôn.
      if (before?.delivery_km == null && o.delivery_km != null && (await isAutoMode(property.id)))
        await sendAutoBills(property.id, o.conversation_id);
      return o;
    });
  });
  // Đặt tài xế giao hàng (Grab; chưa có khoá Grab thì chế độ thử): báo giá → đặt → cập nhật trạng thái → huỷ
  app.post('/api/v1/inbox/orders/:id/courier/quote', async (r: any, p) => {
    if (!staff(r, p)) return;
    return run(p, () => quoteCourier(property.id, r.params.id, r.body || {}));
  });
  app.post('/api/v1/inbox/orders/:id/courier', async (r: any, p) => {
    if (!staff(r, p)) return;
    return run(p, () => bookCourier(property.id, r.params.id, r.body || {}));
  });
  app.post('/api/v1/inbox/orders/:id/courier/refresh', async (r: any, p) => {
    if (!staff(r, p)) return;
    return run(p, () => refreshCourier(property.id, r.params.id));
  });
  app.delete('/api/v1/inbox/orders/:id/courier', async (r: any, p) => {
    if (!staff(r, p)) return;
    return run(p, () => cancelCourier(property.id, r.params.id));
  });
}
