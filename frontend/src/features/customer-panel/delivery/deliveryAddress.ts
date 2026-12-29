import type { Order } from '../../inbox/types';
import type { DeliveryQuote } from './mapApi';

/**
 * Địa chỉ giao của đơn (lưu ở máy chủ). Toạ độ, số phút, phí lấy theo lần chọn vị trí trên máy nếu cùng địa chỉ.
 * Chưa có đơn giao: vị trí nhân viên chọn ở tab Giao hàng (báo km, phí ship cho khách).
 */
export function deliveryAddressOf(picked: DeliveryQuote | null, order: Order | null): DeliveryQuote | null {
  if (order?.fulfillment !== 'delivery') return picked;
  if (!order.address) return null;
  if (picked?.address === order.address) return picked;
  return {
    address: order.address,
    km: order.delivery_km == null ? null : Number(order.delivery_km),
    fee: Number(order.delivery_fee),
  };
}
