// Sự kiện trực tiếp: service gọi broadcast(tên, dữ liệu) → mọi trang nhân viên đang mở nhận ngay qua /api/v1/inbox/stream.
import { EventEmitter } from 'node:events';
export type InboxEventName =
  | 'message.created'
  | 'message.updated'
  | 'message.deleted'
  | 'conversation.updated'
  | 'conversation.deleted'
  | 'profile.updated'
  | 'agreement.updated'
  | 'deposit.created'
  | 'deposit.paid'
  | 'deposit.sent'
  | 'summary.updated'
  | 'companions.updated'
  | 'order.updated'
  | 'booking.updated';
export type InboxEvent = { name: InboxEventName; data: any };
export const inboxEvents = new EventEmitter();
inboxEvents.setMaxListeners(0);
export function broadcast(name: InboxEventName, data: any) {
  inboxEvents.emit('event', { name, data } satisfies InboxEvent);
}
