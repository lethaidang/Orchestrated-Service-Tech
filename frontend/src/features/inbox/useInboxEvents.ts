import { useCallback, useRef } from 'react';
import type { InboxData } from './useInboxData';
import type { Conversation, InboxEvent } from './types';

const isPageVisible = () => document.visibilityState === 'visible';

interface InboxEventOptions {
  data: InboxData;
  selectedId: string;
  reloadConversations: () => void;
  onConversationDeleted: (id: string) => void;
  onMessageDeleted: (id: string | number) => void;
}

/** Đưa sự kiện trực tiếp vào cache, rồi chuyển tiếp cho panel Tích hợp. */
export function useInboxEvents(options: InboxEventOptions) {
  const { data, selectedId, reloadConversations, onConversationDeleted, onMessageDeleted } = options;
  const listeners = useRef(new Set<(event: InboxEvent) => void>());

  const subscribe = useCallback((listener: (event: InboxEvent) => void) => {
    listeners.current.add(listener);
    return () => {
      listeners.current.delete(listener);
    };
  }, []);

  const isBeingRead = (id: string) => id === selectedId && isPageVisible();

  const handleEvent = (event: InboxEvent) => {
    switch (event.name) {
      case 'message.created':
      case 'message.updated':
        data.upsertMessage(event.data);
        if (event.data.role === 'guest' && isBeingRead(event.data.conversation_id))
          void data.markRead(event.data.conversation_id);
        break;
      case 'message.deleted':
        data.removeMessage(event.data.conversation_id, event.data.id);
        onMessageDeleted(event.data.id);
        break;
      case 'conversation.updated': {
        const { last_message_preview, ...changes } = event.data;
        if (!data.findConversation(changes.id)) return reloadConversations();
        const preview = last_message_preview === undefined ? {} : { preview: last_message_preview };
        data.patchConversation(changes.id, { ...changes, ...preview });
        if (isBeingRead(changes.id)) void data.markRead(changes.id);
        break;
      }
      case 'conversation.deleted':
        onConversationDeleted(event.data.id);
        break;
      case 'profile.updated':
      case 'order.updated':
      case 'booking.updated':
        data.patchConversation(event.data.conversation_id, conversationBadges(event));
        break;
    }
    for (const listener of listeners.current) listener(event);
  };

  return { handleEvent, subscribe };
}

type BadgeEvent = Extract<InboxEvent, { name: 'profile.updated' | 'order.updated' | 'booking.updated' }>;

/** Nhãn đơn, bàn, ghi chú ở danh sách chat lấy từ cùng dữ liệu với panel Tích hợp. */
function conversationBadges(event: BadgeEvent): Partial<Conversation> {
  switch (event.name) {
    case 'profile.updated':
      return {
        guest_full_name: event.data.full_name || null,
        guest_phone: event.data.phone || null,
        guest_country: event.data.country || null,
        has_notes: Boolean(event.data.notes?.trim()),
      };
    case 'order.updated':
      return {
        order_code: event.data.code,
        order_status: event.data.status,
        order_total: event.data.total,
        order_fulfillment: event.data.fulfillment,
        order_payment: event.data.payment_status,
      };
    case 'booking.updated':
      return {
        booking_code: event.data.code,
        booking_status: event.data.status,
        booking_at: event.data.booked_at,
        booking_party: event.data.party_size,
      };
  }
}
