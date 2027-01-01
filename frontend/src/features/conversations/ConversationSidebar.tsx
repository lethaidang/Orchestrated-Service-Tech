import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { errorMessage } from '../../shared/lib/errors';
import { ActionMenu } from '../../shared/ui/ActionMenu';
import { simulateGuestMessage } from '../inbox/demo';
import { useInbox } from '../inbox/InboxContext';
import { conversationsQuery } from '../inbox/queries';
import type { LastRoles } from '../inbox/useInboxData';
import { AccountFooter } from './AccountFooter';
import { ConversationList } from './ConversationList';
import { FILTERS, type ConversationFilter } from './filters';
import { useDragScroll } from './useDragScroll';

interface ConversationSidebarProps {
  isDev: boolean;
  isSignedIn: boolean;
  isLive: boolean;
  selectedId: string;
  lastRoles: LastRoles;
  onReload: () => void;
  onShowQuestions: () => void;
  onDropConversation: (id: string) => void;
}

export function ConversationSidebar(props: ConversationSidebarProps) {
  const { isDev, isSignedIn, isLive, selectedId, lastRoles } = props;
  const { status } = useInbox();
  const [filter, setFilter] = useState<ConversationFilter>('all');
  const chipRow = useDragScroll<HTMLDivElement>();
  const [search, setSearch] = useState('');
  const { data: conversations = [] } = useQuery(conversationsQuery);
  const waitingCount = conversations.filter((row) => row.needs_staff_at).length;

  const simulate = () =>
    simulateGuestMessage().catch((error) => status.show(`Giả lập lỗi: ${errorMessage(error)}`));

  return (
    <aside className="co-side" aria-label="Hộp thư" inert={!isSignedIn}>
      <div className="co-top">
        <h2 className="co-sr">Hộp thư</h2>
        <div className="co-find">
          <label className="co-search">
            <svg
              viewBox="0 0 24 24"
              width="17"
              height="17"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="6.5" />
              <path d="m20 20-4.2-4.2" />
            </svg>
            <input
              type="search"
              placeholder="Tìm cuộc trò chuyện…"
              aria-label="Tìm cuộc trò chuyện"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <ActionMenu className="co-boxmenu" trigger="⋯" label="Tuỳ chọn hộp thư" title="Tuỳ chọn">
            <div className="co-menu" role="menu">
              <button type="button" onClick={props.onShowQuestions}>
                Câu cần chủ quán trả lời
              </button>
              <button type="button" onClick={props.onReload}>
                Tải lại danh sách
              </button>
              {isDev && (
                <button
                  type="button"
                  title="Chỉ có ở bản chạy thử: tạo một tin nhắn giả từ Messenger / Instagram / Zalo"
                  onClick={simulate}
                >
                  ＋ Giả lập tin nhắn khách
                </button>
              )}
            </div>
          </ActionMenu>
        </div>
        <div ref={chipRow} className="co-chips" role="toolbar" aria-label="Lọc hội thoại">
          {FILTERS.map(({ value, label, isChannel }) => (
            <button
              key={value}
              type="button"
              className="co-chip"
              aria-pressed={value === filter}
              onClick={() => setFilter(value)}
            >
              {isChannel && <i className={`co-dot ${value}`} />}
              {label}
              {value === 'staff' && waitingCount > 0 && <b className="co-chip-count">{waitingCount}</b>}
            </button>
          ))}
        </div>
      </div>
      <ConversationList
        filter={filter}
        search={search.trim()}
        isSignedIn={isSignedIn}
        selectedId={selectedId}
        lastRoles={lastRoles}
        onDropConversation={props.onDropConversation}
      />
      <SyncNote isLive={isLive} />
      <AccountFooter isSignedIn={isSignedIn} isLive={isLive} />
    </aside>
  );
}

function SyncNote({ isLive }: { isLive: boolean }) {
  const { data: conversations = [] } = useQuery(conversationsQuery);
  const unread = conversations.filter((row) => Number(row.unread_count) > 0).length;
  return (
    <p className="co-sync">
      {!isLive && 'Đang kết nối… · '}
      {conversations.length} hội thoại
      {unread > 0 && ` · ${unread} chưa đọc`}
    </p>
  );
}
