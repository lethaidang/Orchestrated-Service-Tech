import { BOOKING_STATUS, ORDER_STATUS, isOrderOpen } from '../inbox/labels';
import type { Booking, Order } from '../inbox/types';
import type { ProfileValues } from './useGuestProfile';

export interface StatusChip {
  text: string;
  tone: 'none' | 'sent' | 'accepted' | 'void';
  title?: string;
}

export function guestChip(values: ProfileValues): StatusChip {
  const missing = [
    ['họ tên', values.full_name],
    ['địa chỉ', values.address],
    ['SĐT', values.phone],
  ]
    .filter(([, value]) => !value.trim())
    .map(([label]) => label);
  if (!missing.length) return { text: '✓ Đủ thông tin', tone: 'accepted' };
  return {
    text: missing.length === 1 ? `Thiếu ${missing[0]}` : `Thiếu ${missing.length} mục`,
    tone: 'sent',
    title: `Thiếu: ${missing.join(', ')}. Bấm “✦ Tích hợp” để điền từ đoạn chat, hoặc nhập tay.`,
  };
}

export const isPaidAndOpen = (order: Order) => order.payment_status === 'paid' && isOrderOpen(order.status);

export function orderChip(order: Order | null): StatusChip {
  if (!order) return { text: 'Chưa có đơn', tone: 'none' };
  if (isPaidAndOpen(order)) return { text: 'Đã thanh toán', tone: 'accepted' };
  return { text: ORDER_STATUS[order.status], tone: order.status === 'completed' ? 'accepted' : 'sent' };
}

export function deliveryChip(order: Order | null, hasAddress: boolean): StatusChip {
  if (order?.fulfillment !== 'delivery') return { text: 'Chưa có đơn giao', tone: 'none' };
  if (order.status === 'completed') return { text: 'Đã giao', tone: 'accepted' };
  if (order.payment_status !== 'paid') return { text: 'Chờ thanh toán', tone: 'none' };
  return hasAddress
    ? { text: `Mã ${order.code}`, tone: 'accepted' }
    : { text: 'Chưa có địa chỉ', tone: 'sent' };
}

export function bookingChip(booking: Booking | null): StatusChip {
  if (!booking) return { text: 'Chưa đặt', tone: 'none' };
  const text = BOOKING_STATUS[booking.status];
  if (booking.status === 'no_show') return { text, tone: 'void' };
  return { text, tone: booking.status === 'booked' ? 'sent' : 'accepted' };
}
