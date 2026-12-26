import { queryOptions } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import type { Conversation, Message } from './types';

export const MESSAGE_PAGE_SIZE = 50;

export interface MessageThread {
  items: Message[];
  hasOlder: boolean;
}

export const conversationPath = (id: string) => `/api/v1/inbox/conversations/${encodeURIComponent(id)}`;
export const messagePath = (id: Message['id']) => `/api/v1/inbox/messages/${encodeURIComponent(id)}`;

export function compareConversations(a: Conversation, b: Conversation) {
  const time = (c: Conversation) => new Date(c.last_message_at || 0).getTime();
  return Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned)) || time(b) - time(a);
}

export async function fetchMessagePage(id: string, before?: Message): Promise<MessageThread> {
  const params = new URLSearchParams({ limit: String(MESSAGE_PAGE_SIZE) });
  if (before) {
    params.set('before', before.created_at);
    params.set('before_id', String(before.id));
  }
  const items = await api<Message[]>(`${conversationPath(id)}/messages?${params}`);
  return { items, hasOlder: items.length === MESSAGE_PAGE_SIZE };
}

// Hai query này chỉ tải khi useInboxData gọi (mở chat, kết nối lại); component đọc cache nên để enabled: false.
export const conversationsQuery = queryOptions({
  queryKey: ['conversations'],
  queryFn: async () => (await api<Conversation[]>('/api/v1/inbox/conversations')).sort(compareConversations),
  enabled: false,
});

export const messagesQuery = (id: string) =>
  queryOptions({
    queryKey: ['messages', id],
    queryFn: () => fetchMessagePage(id),
    enabled: false,
  });
