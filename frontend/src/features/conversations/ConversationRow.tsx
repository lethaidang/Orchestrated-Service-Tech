import type { CSSProperties, ReactNode } from 'react';
import { formatListTime, formatShortDateTime } from '../../shared/lib/format';
import { ActionMenu } from '../../shared/ui/ActionMenu';
import { ASSISTANT_ID, CHANNELS, ORDER_STATUS, displayName, isOrderOpen } from '../inbox/labels';
import type { ChannelName, Conversation, MessageRole } from '../inbox/types';
import { GuestPicture, avatarColor } from './GuestAvatar';

export function AssistantRow({ isSelected, onSelect }: { isSelected: boolean; onSelect: () => void }) {
  return (
    <li className={`co-row pinned${isSelected ? ' selected' : ''}`} data-id={ASSISTANT_ID} onClick={onSelect}>
      <RowAvatar seed="booking" isSelected={isSelected} className="ai">
        AI
      </RowAvatar>
      <div className="co-body">
        <div className="co-line">
          <RowOpenButton isSelected={isSelected} describedBy="co-row-assistant">
            Trợ lý AI
          </RowOpenButton>
          <PinMark />
        </div>
        <div className="co-line" id="co-row-assistant">
          <span className="co-preview">Thực đơn, đặt món, đặt bàn và giao hàng</span>
        </div>
      </div>
    </li>
  );
}

interface RowOpenButtonProps {
  isSelected: boolean;
  describedBy: string;
  children: ReactNode;
}

/** Nút mở chat cho bàn phím và trình đọc màn hình. Bấm chuột ở đâu trong dòng cũng mở, do thẻ li xử lý. */
function RowOpenButton({ isSelected, describedBy, children }: RowOpenButtonProps) {
  return (
    <button
      type="button"
      className="co-name co-row-open"
      aria-current={isSelected || undefined}
      aria-describedby={describedBy}
    >
      {children}
    </button>
  );
}

interface ConversationRowProps {
  conversation: Conversation;
  lastRole: MessageRole | undefined;
  isSelected: boolean;
  onSelect: () => void;
  onTogglePin: () => void;
  onDelete: () => void;
}

export function ConversationRow(props: ConversationRowProps) {
  const { conversation, lastRole, isSelected, onSelect, onTogglePin, onDelete } = props;
  const unread = Number(conversation.unread_count);
  const summaryId = `co-row-${conversation.id}`;
  return (
    <li
      className={['co-row', unread > 0 && 'unread', isSelected && 'selected'].filter(Boolean).join(' ')}
      data-id={conversation.id}
      onClick={(event) => !(event.target as Element).closest('.co-actions') && onSelect()}
    >
      <RowAvatar seed={conversation.id} isSelected={isSelected}>
        <GuestPicture conversation={conversation} />
        <ChannelBadge channel={conversation.channel} />
      </RowAvatar>
      <div className="co-body">
        <div className="co-line">
          <RowOpenButton isSelected={isSelected} describedBy={summaryId}>
            {displayName(conversation)}
          </RowOpenButton>
          {conversation.is_pinned && <PinMark />}
          <span className="co-time">{formatListTime(conversation.last_message_at)}</span>
          <ActionMenu trigger="⋯" label="Thao tác với đoạn chat" title="Thao tác">
            <div className="co-menu" role="menu">
              <button type="button" onClick={onTogglePin}>
                {conversation.is_pinned ? 'Bỏ ghim khỏi đầu' : 'Ghim lên đầu'}
              </button>
              <button type="button" className="danger" onClick={onDelete}>
                Xóa đoạn chat
              </button>
            </div>
          </ActionMenu>
        </div>
        <div className="co-line" id={summaryId}>
          <span className="co-preview">
            {lastRole === 'ai' && <span className="co-prefix">AI: </span>}
            {lastRole === 'staff' && <span className="co-prefix">Bạn: </span>}
            {conversation.preview}
          </span>
          {unread > 0 && (
            <span className="co-pill">
              {unread}
              <span className="co-sr"> tin chưa đọc</span>
            </span>
          )}
        </div>
        <div className="co-tags">
          <ChannelTag channel={conversation.channel} />
          <StatusTags conversation={conversation} />
        </div>
      </div>
    </li>
  );
}

function PinMark() {
  return (
    <span className="co-pin" role="img" title="Đã ghim lên đầu" aria-label="Đã ghim lên đầu">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 3h6l-1 7 4 4H6l4-4-1-7zM12 14v7" />
      </svg>
    </span>
  );
}

/** Ký hiệu kênh ở góc ảnh khách; tên kênh đã đọc ở nhãn bên cạnh. */
function ChannelBadge({ channel }: { channel: ChannelName }) {
  return (
    CHANNELS[channel] && (
      <span className={`co-badge ${channel}`} aria-hidden="true">
        {CHANNELS[channel].short}
      </span>
    )
  );
}

function StatusTags({ conversation }: { conversation: Conversation }) {
  const { order_status, order_payment, order_fulfillment } = conversation;
  const isPaid = order_payment === 'paid';
  return (
    <>
      {conversation.needs_staff_at ? (
        <span className="co-bk needs-staff">Cần nhân viên</span>
      ) : (
        conversation.mode === 'human' && <span className="co-tag">AI tạm dừng</span>
      )}
      {order_status && isOrderOpen(order_status) && (
        <span className={`co-bk ${isPaid ? 'paid' : order_status}`}>
          {order_fulfillment === 'delivery' ? 'Giao' : 'Mang về'} ·{' '}
          {isPaid ? 'Đã thanh toán' : ORDER_STATUS[order_status]}
        </span>
      )}
      {conversation.booking_status === 'booked' && conversation.booking_at && (
        <span className="co-bk booked">Bàn · {formatShortDateTime(conversation.booking_at)}</span>
      )}
    </>
  );
}

function ChannelTag({ channel }: { channel: ChannelName }) {
  return CHANNELS[channel] && <span className="co-bk co-ch">{CHANNELS[channel].label}</span>;
}

interface RowAvatarProps {
  seed: string;
  isSelected: boolean;
  className?: string;
  children: ReactNode;
}

function RowAvatar({ seed, isSelected, className, children }: RowAvatarProps) {
  return (
    <div
      className={['co-ravatar', isSelected && 'on', className].filter(Boolean).join(' ')}
      style={{ '--av': avatarColor(seed) } as CSSProperties}
    >
      {children}
    </div>
  );
}
