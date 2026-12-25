import { useQuery } from '@tanstack/react-query';
import { Fragment, useState, type MouseEvent } from 'react';
import { formatClockTime, formatDayLabel, isSameDay } from '../../shared/lib/format';
import { matches } from '../../shared/lib/media';
import { useInbox } from '../inbox/InboxContext';
import { fetchMessagePage, messagesQuery } from '../inbox/queries';
import type { Conversation, Message } from '../inbox/types';
import { MessageBubble } from './MessageBubble';
import { useMessageScroll } from './useMessageScroll';

const NO_MESSAGES: Message[] = [];
const LOAD_OLDER_AT = 80;

/** Kết quả nội bộ của AI và nháp từ chế độ Duyệt cũ không phải tin nhắn. */
const isChatMessage = (message: Message) => message.role !== 'tool' && message.delivery_status !== 'draft';

export function MessageList({ conversation }: { conversation: Conversation }) {
  const { data } = useInbox();
  const { data: thread, isError } = useQuery(messagesQuery(conversation.id));
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [touchedId, setTouchedId] = useState<Message['id'] | null>(null);
  const items = thread?.items ?? NO_MESSAGES;
  const scroll = useMessageScroll(items);
  const messages = items.filter(isChatMessage);

  const loadOlder = async () => {
    if (isLoadingOlder || !thread?.hasOlder || !items.length) return;
    setIsLoadingOlder(true);
    try {
      const older = await fetchMessagePage(conversation.id, items[0].created_at);
      scroll.keepPosition();
      data.updateThread(conversation.id, (current) => {
        const known = new Set(current.items.map((message) => message.id));
        return {
          items: [...older.items.filter((message) => !known.has(message.id)), ...current.items],
          hasOlder: older.hasOlder,
        };
      });
    } catch {
      /* giữ tin đang có, lần cuộn sau thử lại */
    } finally {
      setIsLoadingOlder(false);
    }
  };

  const handleScroll = () => {
    scroll.onScroll();
    if (scroll.container.current!.scrollTop < LOAD_OLDER_AT) void loadOlder();
  };

  // Máy cảm ứng không rê chuột được: chạm vào tin mới hiện nút ⋯ và ☺ của tin đó, chạm chỗ khác thì ẩn.
  const toggleTools = (event: MouseEvent) => {
    if (matches('(hover: hover)')) return;
    const target = event.target as Element;
    if (target.closest('.co-msg-menu, .co-react')) return;
    const id = target.closest<HTMLElement>('.co-msg')?.dataset.id ?? null;
    setTouchedId((current) => (current === id ? null : id));
  };

  return (
    <>
      <div
        ref={scroll.container}
        className="co-msgs"
        role="log"
        aria-live="polite"
        onScroll={handleScroll}
        onClick={toggleTools}
      >
        {isError && <div className="co-placeholder">Không tải được tin nhắn.</div>}
        {!isError && !thread && <div className="co-placeholder">Đang tải tin nhắn…</div>}
        {thread && !items.length && <div className="co-placeholder">Chưa có tin nhắn.</div>}
        {thread?.hasOlder && (
          <div className="co-older">
            {isLoadingOlder ? 'Đang tải tin cũ hơn…' : '↑ Kéo lên để xem tin cũ hơn'}
          </div>
        )}
        {messages.map((message, index) => {
          const date = new Date(message.created_at);
          const previous = messages[index - 1];
          const startsDay = !previous || !isSameDay(new Date(previous.created_at), date);
          return (
            <Fragment key={message.id}>
              {startsDay && <div className="co-day">{formatDayLabel(date)}</div>}
              {message.role === 'note' ? (
                <StaffNote message={message} />
              ) : (
                <MessageBubble
                  message={message}
                  conversation={conversation}
                  showTools={touchedId === String(message.id)}
                />
              )}
            </Fragment>
          );
        })}
      </div>
      <button
        type="button"
        className="co-down"
        aria-label="Xuống tin mới nhất"
        hidden={!scroll.isFarFromBottom}
        onClick={scroll.scrollToBottom}
      >
        ⌄<span hidden={!scroll.unseenCount}>{scroll.unseenCount}</span>
      </button>
    </>
  );
}

function StaffNote({ message }: { message: Message }) {
  const content = message.content ?? '';
  const tone = content.startsWith('✅') ? ' ok' : content.startsWith('❌') ? ' bad' : '';
  return (
    <div className={`co-note${tone}`}>
      {content}
      <small>Chỉ nhân viên thấy · {formatClockTime(message.created_at)}</small>
    </div>
  );
}
