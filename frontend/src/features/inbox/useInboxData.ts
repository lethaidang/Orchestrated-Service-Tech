import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { api } from '../../shared/api/client';
import {
  compareConversations,
  conversationPath,
  conversationsQuery,
  messagesQuery,
  type MessageThread,
} from './queries';
import type { Conversation, Message, MessageRole } from './types';

export type LastRoles = Readonly<Record<string, MessageRole | undefined>>;
type SetLastRole = (conversationId: string, role: MessageRole) => void;

const isInFlight = (message: Message) =>
  message.delivery_status === 'queued' || message.delivery_status === 'sending';

/** Phản hồi của lệnh gửi có thể về sau sự kiện "đã gửi": không để trạng thái cũ kéo tin lùi lại "Đang gửi". */
const updateMessage = (item: Message, message: Message): Message =>
  isInFlight(message) && item.delivery_status && !isInFlight(item)
    ? { ...item, ...message, delivery_status: item.delivery_status }
    : { ...item, ...message };

/** Sự kiện trực tiếp có thể tới muộn, nên tin chưa có được chèn theo giờ gửi chứ không luôn đặt ở cuối. */
function mergeMessage({ items, hasOlder }: MessageThread, message: Message) {
  if (items.some((item) => item.id === message.id))
    return items.map((item) => (item.id === message.id ? updateMessage(item, message) : item));
  const sentAt = Date.parse(message.created_at);
  const next = items.findIndex((item) => Date.parse(item.created_at) > sentAt);
  if (next < 0) return [...items, message];
  if (next === 0 && hasOlder) return items; // thuộc phần chưa tải, cuộn lên sẽ thấy
  return items.toSpliced(next, 0, message);
}

/** Mọi thay đổi trên danh sách chat và tin nhắn đã tải. Component chỉ đọc cache và gọi các hàm này. */
function createInboxData(queryClient: QueryClient, setLastRole: SetLastRole) {
  const conversations = () => queryClient.getQueryData(conversationsQuery.queryKey) ?? [];
  const findConversation = (id: string) => conversations().find((row) => row.id === id);

  const updateConversations = (update: (rows: Conversation[]) => Conversation[]) =>
    queryClient.setQueryData(conversationsQuery.queryKey, (rows) => rows && update(rows));

  const updateThread = (id: string, update: (thread: MessageThread) => MessageThread) =>
    queryClient.setQueryData(messagesQuery(id).queryKey, (thread) => thread && update(thread));

  const patchConversation = (id: string, changes: Partial<Conversation>) =>
    updateConversations((rows) =>
      rows.map((row) => (row.id === id ? { ...row, ...changes } : row)).sort(compareConversations),
    );

  return {
    findConversation,
    patchConversation,
    updateThread,

    loadConversations: () => queryClient.fetchQuery({ ...conversationsQuery, staleTime: 0 }),

    async loadMessages(id: string) {
      const thread = await queryClient.fetchQuery({ ...messagesQuery(id), staleTime: 0 });
      const last = thread.items.at(-1);
      if (last) setLastRole(id, last.role);
    },

    dropConversation(id: string) {
      updateConversations((rows) => rows.filter((row) => row.id !== id));
      queryClient.removeQueries({ queryKey: messagesQuery(id).queryKey });
    },

    /** Thêm tin mới hoặc cập nhật tin đã có (sửa, thu hồi, trạng thái gửi, cảm xúc). */
    upsertMessage(message: Message) {
      const id = message.conversation_id;
      if (!id) return;
      const thread = queryClient.getQueryData(messagesQuery(id).queryKey);
      if (thread) {
        const items = mergeMessage(thread, message);
        updateThread(id, () => ({ ...thread, items }));
        if (items.at(-1)?.id !== message.id) return; // tin cũ được cập nhật: tin cuối không đổi
      }
      if (message.role !== 'note') setLastRole(id, message.role);
    },

    removeMessage(id: string, messageId: Message['id']) {
      const items = queryClient.getQueryData(messagesQuery(id).queryKey)?.items;
      if (!items) return;
      const rest = items.filter((item) => String(item.id) !== String(messageId));
      updateThread(id, (thread) => ({ ...thread, items: rest }));
      const last = rest.findLast((item) => item.role !== 'note' && item.role !== 'tool');
      if (last) setLastRole(id, last.role);
    },

    async markRead(id: string) {
      if (!Number(findConversation(id)?.unread_count)) return;
      patchConversation(id, { unread_count: 0 });
      await api(`${conversationPath(id)}/read`, { method: 'POST' }).catch(() => undefined);
    },

    /** Nhân viên vừa nhắn: AI tạm dừng, và chat đang giao cho nhân viên được trả lại cho AI như server làm. */
    noteStaffReply: (id: string) =>
      patchConversation(id, { last_staff_at: new Date().toISOString(), mode: 'ai' }),
  };
}

export type InboxData = ReturnType<typeof createInboxData>;

export function useInboxData() {
  const queryClient = useQueryClient();
  const [lastRoles, setLastRoles] = useState<LastRoles>({});
  const data = useMemo(
    () =>
      createInboxData(queryClient, (id, role) =>
        setLastRoles((roles) => (roles[id] === role ? roles : { ...roles, [id]: role })),
      ),
    [queryClient],
  );
  return { data, lastRoles };
}
