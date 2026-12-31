import type { Order } from '../../inbox/types';
import type { PanelDraft } from '../usePanelDraft';
import type { DeliveryQuote } from './mapApi';

/** Phí ship đã nằm trong tổng bill. Đơn cũ (trước 01/01/2027) chỉ thu tiền món, ship khách trả tài xế. */
export const isShipInBill = (order: Order) => Number(order.total) > Number(order.subtotal);

/** Vị trí đã tìm / đã chọn cho đúng địa chỉ khách đang có; địa chỉ vừa sửa thì vị trí cũ không dùng được. */
export function quoteFor(address: string, draft: Pick<PanelDraft, 'delivery' | 'located'>) {
  const wanted = address.trim();
  const isMatch = wanted && (draft.located === wanted || draft.delivery?.address === wanted);
  return isMatch ? draft.delivery : null;
}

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
