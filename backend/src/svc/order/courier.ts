// Đặt tài xế cho đơn giao hàng (Grab, hoặc chế độ thử khi chưa có khoá): báo giá, đặt, cập nhật, huỷ.
// Chuyến lưu ở cột courier của đơn. Tài xế báo đã giao thì nhân viên vẫn tự bấm "Đã giao thành công" để nhắn khách.
import { query } from '../../db.js';
import { broadcast } from '../../shared/events.js';
import { FnbError } from '../../shared/errors.js';
import { getShop } from '../shop/index.js';
import {
  ACTIVE_TRIP,
  CANCELLABLE_TRIP,
  SHOP_COORD,
  courierProvider,
  type CourierRequest,
  type CourierService,
  type CourierTrip,
  type CourierVehicle,
} from '../shipping/index.js';
import { orderPayload } from './order.js';

const SERVICES: CourierService[] = ['INSTANT', 'SAME_DAY'];
const VEHICLES: CourierVehicle[] = ['BIKE', 'CAR'];

async function deliveryOrder(propertyId: string, id: string) {
  const o = (
    await query<any>('select * from svc_order.orders where id=$1 and property_id=$2', [id, propertyId])
  ).rows[0];
  if (!o) throw new FnbError('Không tìm thấy đơn.', 404);
  if (o.fulfillment !== 'delivery' || !o.address)
    throw new FnbError('Chỉ đặt tài xế cho đơn giao tận nơi đã có địa chỉ giao.');
  if (o.status === 'cancelled' || o.status === 'completed')
    throw new FnbError('Đơn đã đóng, không đặt tài xế được.');
  return o;
}

const coord = (v: unknown) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : null);

async function tripRequest(propertyId: string, o: any, b: any): Promise<CourierRequest> {
  const shop = await getShop(propertyId);
  const service: CourierService = SERVICES.includes(b?.service) ? b.service : 'INSTANT';
  const vehicle: CourierVehicle = VEHICLES.includes(b?.vehicle) ? b.vehicle : 'BIKE';
  return {
    orderCode: o.code,
    service,
    vehicle,
    origin: { address: shop.address || shop.name, lat: SHOP_COORD.lat, lon: SHOP_COORD.lon, name: shop.name },
    destination: {
      address: o.address,
      lat: coord(b?.to?.lat),
      lon: coord(b?.to?.lon),
      name: o.guest_name,
      phone: o.guest_phone,
    },
    items: (o.items || []).map((x: any) => ({ name: String(x.name), qty: Number(x.qty) || 1 })),
    cod: b?.cod ? Number(o.total) : 0, // món + ship: quán trả cước cho tài xế
    note: String(b?.note ?? o.notes ?? '')
      .trim()
      .slice(0, 200),
    km: o.delivery_km == null ? null : Number(o.delivery_km),
  };
}

async function saveCourier(
  propertyId: string,
  id: string,
  courier: any,
  extra: Record<string, unknown> = {},
) {
  const sets = ['courier=$3::jsonb', 'updated_at=now()'],
    values: unknown[] = [id, propertyId, JSON.stringify(courier)];
  for (const [k, v] of Object.entries(extra)) {
    values.push(v);
    sets.push(`${k}=$${values.length}`);
  }
  const r = (
    await query<any>(
      `update svc_order.orders set ${sets.join(',')} where id=$1 and property_id=$2 returning *`,
      values,
    )
  ).rows[0];
  const out = orderPayload(r);
  await broadcast('order.updated', out, propertyId);
  return out;
}

/** Tài xế thật đã nhận / đã lấy hàng: ghi tên + số lên đơn (in bill, nhắn khách), chuyển đơn sang "Đang giao". */
function orderChanges(o: any, trip: CourierTrip, live: boolean) {
  const extra: Record<string, unknown> = {};
  if (!live || !trip.driver) return extra;
  if (trip.driver.name) extra.shipper_name = trip.driver.name.slice(0, 120);
  if (trip.driver.phone) extra.shipper_phone = String(trip.driver.phone).slice(0, 30);
  if (trip.status === 'delivering' && ['confirmed', 'preparing', 'ready'].includes(o.status))
    extra.status = 'delivering';
  return extra;
}

export async function quoteCourier(propertyId: string, id: string, b: any) {
  const o = await deliveryOrder(propertyId, id);
  const provider = courierProvider();
  const quotes = await provider.quote(await tripRequest(propertyId, o, b));
  return { provider: provider.name, live: provider.live, quotes };
}

export async function bookCourier(propertyId: string, id: string, b: any) {
  const o = await deliveryOrder(propertyId, id);
  if (o.courier && ACTIVE_TRIP.includes(o.courier.status))
    throw new FnbError('Đơn này đang có tài xế. Huỷ chuyến cũ trước khi đặt lại.', 409);
  if (o.payment_status !== 'paid' && !b?.cod)
    throw new FnbError('Khách chưa thanh toán: bật "Tài xế thu hộ" hoặc chờ khách chuyển khoản rồi đặt.');
  const provider = courierProvider();
  const req = await tripRequest(propertyId, o, b);
  const trip = await provider.book(req);
  const now = new Date().toISOString();
  return saveCourier(
    propertyId,
    id,
    {
      provider: provider.name,
      live: provider.live,
      service: req.service,
      vehicle: req.vehicle,
      cod: req.cod,
      note: req.note || null,
      booked_at: now,
      updated_at: now,
      ...trip,
    },
    orderChanges(o, trip, provider.live),
  );
}

export async function refreshCourier(propertyId: string, id: string) {
  const o = await deliveryOrder(propertyId, id);
  const c = o.courier;
  if (!c?.delivery_id) throw new FnbError('Đơn chưa đặt tài xế.', 404);
  if (!ACTIVE_TRIP.includes(c.status)) return orderPayload(o);
  const provider = courierProvider();
  if (provider.name !== c.provider) return orderPayload(o); // đổi từ thử sang Grab thật: chuyến cũ để nguyên
  const trip = await provider.status(c.delivery_id, c.booked_at);
  return saveCourier(
    propertyId,
    id,
    { ...c, ...trip, fee: trip.fee ?? c.fee, updated_at: new Date().toISOString() },
    orderChanges(o, trip, provider.live),
  );
}

export async function cancelCourier(propertyId: string, id: string) {
  const o = await deliveryOrder(propertyId, id);
  const c = o.courier;
  if (!c?.delivery_id || !ACTIVE_TRIP.includes(c.status))
    throw new FnbError('Đơn không có chuyến đang chạy.', 404);
  if (!CANCELLABLE_TRIP.includes(c.status))
    throw new FnbError('Tài xế đã lấy hàng, không huỷ được nữa. Gọi tài xế hoặc hãng để xử lý.', 409);
  const provider = courierProvider();
  if (provider.name === c.provider) await provider.cancel(c.delivery_id);
  return saveCourier(propertyId, id, { ...c, status: 'cancelled', updated_at: new Date().toISOString() });
}
