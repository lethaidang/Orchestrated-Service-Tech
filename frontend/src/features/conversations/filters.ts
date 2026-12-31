import { displayName } from '../inbox/labels';
import type { ChannelName, Conversation } from '../inbox/types';

export type ConversationFilter = 'all' | 'staff' | ChannelName;

export const FILTERS: { value: ConversationFilter; label: string; isChannel?: boolean }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'staff', label: 'Cần nhân viên' },
  { value: 'messenger', label: 'Messenger', isChannel: true },
  { value: 'instagram', label: 'Instagram', isChannel: true },
  { value: 'zalo', label: 'Zalo', isChannel: true },
];

/** Bỏ dấu để gõ "ngoc" vẫn ra "Ngọc", "duc" vẫn ra "Đức". */
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replaceAll('đ', 'd');

export function filterConversations(rows: Conversation[], filter: ConversationFilter, search: string) {
  const query = plain(search);
  return rows.filter((row) => {
    if (filter === 'staff' && !row.needs_staff_at) return false;
    if (filter !== 'all' && filter !== 'staff' && row.channel !== filter) return false;
    return plain(`${displayName(row)} ${row.preview ?? ''}`).includes(query);
  });
}

export const showsAssistantRow = (filter: ConversationFilter, search: string) => filter === 'all' && !search;
