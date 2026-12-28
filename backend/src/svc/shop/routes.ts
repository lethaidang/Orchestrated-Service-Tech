// Shop-service: API thực đơn và thông tin quán cho trang nhân viên.
import type { FastifyInstance } from 'fastify';
import { staffOnly as staff, run } from '../../shared/http.js';
import { getMenu, getMenuForStaff, getShop, normalizeShippers, setMenuItemActive } from './shop.js';
import { SHIP_PRICE } from '../shipping/index.js';

export async function registerShopRoutes(app: FastifyInstance, property: any) {
  app.get('/api/v1/inbox/menu', async (r: any, p) => {
    if (!staff(r, p)) return;
    // ?all=1: trang Thực đơn của nhân viên, kèm món đang tạm hết
    return r.query?.all === '1' ? getMenuForStaff(property.id) : getMenu(property.id);
  });
  app.patch('/api/v1/inbox/menu/:id', async (r: any, p) => {
    if (!staff(r, p)) return;
    if (typeof r.body?.is_active !== 'boolean')
      return p.code(400).send({ error: 'Thiếu trạng thái còn / hết món.' });
    return run(p, () => setMenuItemActive(property.id, r.params.id, r.body.is_active));
  });
  const shopRow = async () => {
    const s = await getShop(property.id);
    return {
      name: s.name,
      address: s.address,
      open_time: s.open_time,
      close_time: s.close_time,
      delivery_fee: s.delivery_fee,
      theme: s.theme || 'logo',
      // shipper quen: nhân viên bấm chọn nhanh khi giao đơn
      shippers: normalizeShippers(s.shippers),
    };
  };
  app.get('/api/v1/inbox/shop', async (r: any, p) => {
    if (!staff(r, p)) return;
    return { ...(await shopRow()), ship_price: SHIP_PRICE };
  });
}
