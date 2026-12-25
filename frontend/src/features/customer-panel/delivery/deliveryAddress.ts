import type { Order } from '../../inbox/types';
import type { DeliveryQuote } from './mapApi';

/** Địa chỉ đang chọn; tải lại trang mà chưa chọn gì thì lấy theo đơn giao hàng. */
export function deliveryAddressOf(picked: DeliveryQuote | null, order: Order | null): DeliveryQuote | null {
  if (picked) return picked;
  if (order?.fulfillment !== 'delivery' || !order.address) return null;
  return {
    address: order.address,
    km: order.delivery_km == null ? null : Number(order.delivery_km),
    fee: Number(order.delivery_fee),
  };
}
