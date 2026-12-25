import type { BookingStatus, ChannelName, Conversation, OrderStatus, PaymentStatus } from './types';

/** Dòng ghim "Trợ lý AI" (khung đặt món thử), không phải hội thoại thật. */
export const ASSISTANT_ID = '__booking__';

export const CHANNELS: Record<ChannelName, { label: string; short: string }> = {
  messenger: { label: 'Messenger', short: 'M' },
  instagram: { label: 'Instagram', short: 'IG' },
  zalo: { label: 'Zalo', short: 'Z' },
  telegram: { label: 'Telegram', short: 'TG' },
  web: { label: 'Web', short: 'W' },
};

export const ORDER_STATUS: Record<OrderStatus, string> = {
  confirmed: 'Đã xác nhận',
  preparing: 'Đang làm',
  ready: 'Xong món',
  delivering: 'Đang giao',
  completed: 'Hoàn tất',
  cancelled: 'Đã huỷ',
};

export const PAYMENT_STATUS: Record<PaymentStatus, string> = {
  unpaid: 'Chưa thanh toán',
  qr_sent: 'Đã gửi QR',
  paid: 'Đã thanh toán',
};

export const BOOKING_STATUS: Record<BookingStatus, string> = {
  booked: 'Đã giữ bàn',
  seated: 'Khách đã đến',
  completed: 'Hoàn tất',
  cancelled: 'Đã huỷ',
  no_show: 'Khách không đến',
};

export const isOrderOpen = (status: OrderStatus | null | undefined) =>
  Boolean(status) && status !== 'completed' && status !== 'cancelled';

type Guest = Pick<Conversation, 'channel' | 'guest_display_name' | 'external_user_id'>;

/** Tên khách trên kênh chat. Họ tên nhân viên điền trong panel Tích hợp không đổi tên này. */
export function displayName({ channel, guest_display_name, external_user_id }: Guest) {
  if (guest_display_name) return guest_display_name;
  const externalId = external_user_id ?? '';
  // Khách web chưa có tên chỉ có mã ẩn danh dạng UUID.
  if (channel === 'web' && /^[0-9a-f-]{16,}$/i.test(externalId))
    return `Khách web #${externalId.slice(0, 4).toUpperCase()}`;
  return externalId || 'Khách';
}
