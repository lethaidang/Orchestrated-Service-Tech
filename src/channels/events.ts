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
  | 'companions.updated';

export type InboxEvent = { name: InboxEventName; data: any };

export const inboxEvents = new EventEmitter();
inboxEvents.setMaxListeners(0);

export function broadcast(name: InboxEventName, data: any) {
  inboxEvents.emit('event', { name, data } satisfies InboxEvent);
}
