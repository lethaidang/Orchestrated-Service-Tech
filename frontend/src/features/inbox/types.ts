export type ChannelName = 'messenger' | 'instagram' | 'zalo' | 'telegram' | 'web';
export type MessageRole = 'guest' | 'staff' | 'ai' | 'note' | 'tool';

export interface Conversation {
  id: string;
  channel: ChannelName;
  channel_account_id: string | null;
  external_user_id: string | null;
  guest_display_name: string | null;
  guest_avatar_url: string | null;
  guest_language: string | null;
  guest_full_name: string | null;
  guest_phone: string | null;
  guest_country: string | null;
  mode: 'ai' | 'human';
  is_pinned: boolean;
  preview: string | null;
  unread_count: number | string;
  last_message_at: string | null;
  last_staff_at: string | null;
  ai_resumed_at: string | null;
  needs_staff_at: string | null;
  needs_staff_reason: string | null;
  qr_sent: boolean;
  order_code: string | null;
  order_status: OrderStatus | null;
  order_total: number | string | null;
  order_fulfillment: Fulfillment | null;
  order_payment: PaymentStatus | null;
  booking_code: string | null;
  booking_status: BookingStatus | null;
  booking_at: string | null;
  booking_party: number | null;
}

export interface Attachment {
  type?: string;
  url?: string;
  image_url?: string;
  qr_data_url?: string;
  mime?: string;
  name?: string;
  size?: number;
  amount?: number | string;
  description?: string;
  payload?: { url?: string; name?: string }; // tệp Zalo / Meta cũ: link nằm trong payload
}

export interface Message {
  id: string | number;
  conversation_id?: string;
  role: MessageRole;
  content: string | null;
  sender_name: string | null;
  created_at: string;
  edited_at?: string | null;
  recalled_at?: string | null;
  delivery_status: 'sent' | 'read' | 'queued' | 'sending' | 'failed' | 'unknown' | 'draft' | null;
  /** Lý do kênh từ chối tin (delivery_status = failed). */
  error?: string | null;
  attachments: Attachment[] | null;
  transcript?: string | null;
  translation_vi?: string | null;
  reaction?: string | null;
  guest_reaction?: string | null;
}

export type OrderStatus = 'confirmed' | 'preparing' | 'ready' | 'delivering' | 'completed' | 'cancelled';
export type PaymentStatus = 'unpaid' | 'qr_sent' | 'paid';
export type Fulfillment = 'delivery' | 'takeaway' | 'dine_in';

export type CourierStatus =
  'finding' | 'assigned' | 'picking_up' | 'delivering' | 'delivered' | 'cancelled' | 'failed';

/** Chuyến tài xế của đơn giao hàng. provider "demo": chế độ thử, chưa có khoá Grab, không có tài xế thật. */
export interface CourierTrip {
  provider: 'grab' | 'demo';
  live: boolean;
  delivery_id: string;
  status: CourierStatus;
  service: 'INSTANT' | 'SAME_DAY';
  vehicle: 'BIKE' | 'CAR';
  fee: number | null;
  cod: number;
  note: string | null;
  driver: { name: string | null; phone: string | null; plate: string | null; vehicle: string | null } | null;
  tracking_url: string | null;
  booked_at: string;
  updated_at: string;
}

export interface Order {
  id: string;
  conversation_id: string;
  code: string;
  status: OrderStatus;
  payment_status: PaymentStatus;
  fulfillment: Fulfillment;
  items: { name: string; qty: number; price: number; note?: string }[];
  subtotal: number | string;
  total: number | string;
  guest_name?: string | null;
  guest_phone?: string | null;
  address: string | null;
  delivery_fee: number | string | null;
  delivery_km: number | string | null;
  shipper_name: string | null;
  shipper_phone: string | null;
  wanted_at: string | null;
  paid_at: string | null;
  /** Khách nhắn "đã chuyển khoản" (AI ghi lại); quán chưa xác nhận đã nhận tiền. */
  /** 'ai_chat': AI tự lên trong chat. */
  source?: string | null;
  transfer_claimed_at?: string | null;
  /** Ghi chú chung của đơn: dị ứng, muỗng đũa, dặn shipper… */
  notes?: string | null;
  courier?: CourierTrip | null;
  created_at: string;
}

export type BookingStatus = 'booked' | 'seated' | 'completed' | 'cancelled' | 'no_show';

export interface Booking {
  id: string;
  conversation_id: string;
  code: string;
  status: BookingStatus;
  booked_at: string;
  party_size: number;
  table_code: string | null;
  area: string | null;
  guest_name: string | null;
  guest_phone: string | null;
  /** Yêu cầu thêm: ghế em bé, sinh nhật, dị ứng… */
  notes?: string | null;
  created_at: string;
}

export interface GuestProfile {
  conversation_id?: string;
  full_name: string | null;
  phone: string | null;
  country: string | null;
  address: string | null;
  notes: string | null;
  /** Ai điền từng ô: "staff" hoặc nguồn khác (AI, kênh chat). */
  filled_by?: Record<string, string>;
  integrated_at?: string | null;
}

/** Sự kiện server đẩy qua /api/v1/inbox/stream. */
export type InboxEvent =
  | { name: 'message.created' | 'message.updated'; data: Message & { conversation_id: string } }
  | { name: 'message.deleted'; data: { id: string | number; conversation_id: string } }
  | {
      name: 'conversation.updated';
      data: Partial<Conversation> & { id: string; last_message_preview?: string | null };
    }
  | { name: 'conversation.deleted'; data: { id: string } }
  | { name: 'profile.updated'; data: GuestProfile & { conversation_id: string } }
  | { name: 'summary.updated'; data: { conversation_id: string } }
  | { name: 'order.updated'; data: Order }
  | { name: 'booking.updated'; data: Booking };
