import { useQuery } from '@tanstack/react-query';
import { useRef, type KeyboardEvent } from 'react';
import { api } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';
import { useInbox } from '../inbox/InboxContext';
import { ASSISTANT_ID } from '../inbox/labels';
import { conversationPath, conversationsQuery } from '../inbox/queries';
import type { Conversation } from '../inbox/types';
import type { LastRoles } from '../inbox/useInboxData';
import { AssistantRow, ConversationRow } from './ConversationRow';
import { filterConversations, showsAssistantRow, type ConversationFilter } from './filters';

const EMPTY_TEXT: Partial<Record<ConversationFilter, string>> = {
  all: 'Chưa có hội thoại nào.',
  staff: 'Không có khách nào đang chờ nhân viên.',
};

interface ConversationListProps {
  filter: ConversationFilter;
  search: string;
  isSignedIn: boolean;
  selectedId: string;
  lastRoles: LastRoles;
  onDropConversation: (id: string) => void;
}

export function ConversationList(props: ConversationListProps) {
  const { filter, search, isSignedIn, selectedId, lastRoles, onDropConversation } = props;
  const { data, status, selectConversation } = useInbox();
  const { data: conversations = [] } = useQuery(conversationsQuery);
  const list = useRef<HTMLUListElement>(null);

  const rows = isSignedIn ? filterConversations(conversations, filter, search) : [];
  const hasAssistantRow = isSignedIn && showsAssistantRow(filter, search);

  const runAction = async (action: () => Promise<void>) => {
    try {
      await action();
    } catch (error) {
      status.show(`Không thực hiện được thao tác: ${errorMessage(error)}`);
    }
  };
  const togglePin = ({ id, is_pinned }: Conversation) =>
    runAction(async () => {
      const result = await api<{ is_pinned: boolean }>(`${conversationPath(id)}/pin`, {
        method: 'POST',
        json: { pinned: !is_pinned },
      });
      data.patchConversation(id, { is_pinned: result.is_pinned });
    });
  const remove = ({ id }: Conversation) =>
    runAction(async () => {
      if (!window.confirm('Xóa đoạn chat này và toàn bộ tin nhắn?')) return;
      await api(conversationPath(id), { method: 'DELETE' });
      onDropConversation(id);
    });

  const moveSelection = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    if ((event.target as Element).closest('.co-actions')) return;
    event.preventDefault();
    const ids = [...(hasAssistantRow ? [ASSISTANT_ID] : []), ...rows.map((row) => row.id)];
    if (!ids.length) return;
    const step = event.key === 'ArrowDown' ? 1 : -1;
    const nextIndex = Math.max(0, Math.min(ids.length - 1, ids.indexOf(selectedId) + step));
    selectConversation(ids[nextIndex], { keepFocus: true });
    const row = list.current?.children[nextIndex];
    row?.scrollIntoView({ block: 'nearest' });
    row?.querySelector<HTMLElement>('.co-row-open')?.focus();
  };

  return (
    <ul ref={list} className="co-list" aria-label="Danh sách hội thoại" onKeyDown={moveSelection}>
      {!isSignedIn && <li className="co-empty">Đăng nhập nhân viên để xem hộp thư ChatOS.</li>}
      {hasAssistantRow && (
        <AssistantRow
          isSelected={selectedId === ASSISTANT_ID}
          onSelect={() => selectConversation(ASSISTANT_ID)}
        />
      )}
      {rows.map((conversation) => (
        <ConversationRow
          key={conversation.id}
          conversation={conversation}
          lastRole={lastRoles[conversation.id]}
          isSelected={selectedId === conversation.id}
          onSelect={() => selectConversation(conversation.id)}
          onTogglePin={() => togglePin(conversation)}
          onDelete={() => remove(conversation)}
        />
      ))}
      {isSignedIn && !rows.length && !hasAssistantRow && (
        <li className="co-empty">
          {search
            ? 'Không tìm thấy hội thoại phù hợp.'
            : (EMPTY_TEXT[filter] ?? 'Chưa có hội thoại nào ở kênh này.')}
        </li>
      )}
    </ul>
  );
}
