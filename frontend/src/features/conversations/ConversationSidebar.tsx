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
        <SidebarTitle />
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
        <div className="co-boxhead">
          <SyncNote isLive={isLive} />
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
      </div>
      <ConversationList
        filter={filter}
        search={search.trim()}
        isSignedIn={isSignedIn}
        selectedId={selectedId}
        lastRoles={lastRoles}
        onDropConversation={props.onDropConversation}
      />
      <AccountFooter isSignedIn={isSignedIn} isLive={isLive} />
    </aside>
  );
}

function SidebarTitle() {
  const { data: conversations = [] } = useQuery(conversationsQuery);
  const unread = conversations.reduce((sum, row) => sum + (Number(row.unread_count) || 0), 0);
  return (
    <div className="co-title">
      <span className="co-mark" aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 4h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H10l-4 4v-4H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z" />
          <path d="M8.5 9h7M8.5 12h4" />
        </svg>
      </span>
      <h2>Hộp thư</h2>
      <span className="co-total" aria-label="Tin chưa đọc" hidden={unread === 0}>
        {unread}
      </span>
    </div>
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
