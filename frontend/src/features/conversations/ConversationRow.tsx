import type { CSSProperties, ReactNode } from 'react';
import { formatListTime, formatShortDateTime } from '../../shared/lib/format';
import { ActionMenu } from '../../shared/ui/ActionMenu';
import { ASSISTANT_ID, CHANNELS, ORDER_STATUS, displayName, isOrderOpen } from '../inbox/labels';
import type { ChannelName, Conversation, MessageRole } from '../inbox/types';
import { GuestPicture, avatarColor } from './GuestAvatar';

export function AssistantRow({ isSelected, onSelect }: { isSelected: boolean; onSelect: () => void }) {
  return (
    <li
      className="co-row pinned"
      role="option"
      data-id={ASSISTANT_ID}
      aria-selected={isSelected}
      onClick={onSelect}
    >
      <RowAvatar seed="booking" isSelected={isSelected} className="ai">
        AI
      </RowAvatar>
      <div className="co-body">
        <div className="co-line">
          <span className="co-name">Trợ lý AI</span>
          <ChannelTag channel="web" />
          <span className="co-time">📌</span>
        </div>
        <div className="co-line">
          <span className="co-preview">Thực đơn, đặt món, đặt bàn và giao hàng</span>
        </div>
      </div>
    </li>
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
  return (
    <li
      className={`co-row${unread > 0 ? ' unread' : ''}`}
      role="option"
      data-id={conversation.id}
      aria-selected={isSelected}
      onClick={(event) => !(event.target as Element).closest('.co-actions') && onSelect()}
    >
      <RowAvatar seed={conversation.id} isSelected={isSelected} isUnread={unread > 0}>
        <GuestPicture conversation={conversation} />
      </RowAvatar>
      <div className="co-body">
        <div className="co-line">
          <span className="co-name">{displayName(conversation)}</span>
          <ChannelTag channel={conversation.channel} />
          {conversation.is_pinned && (
            <span className="co-pin" title="Đã ghim lên đầu" aria-label="Đã ghim lên đầu">
              📌
            </span>
          )}
          {conversation.has_notes && (
            <span className="co-pin" title="Có ghi chú & lưu ý trong panel Tích hợp" aria-label="Có ghi chú">
              📝
            </span>
          )}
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
        <div className="co-line">
          <span className="co-preview">
            {lastRole === 'ai' && <span className="co-prefix">AI: </span>}
            {lastRole === 'staff' && <span className="co-prefix">Bạn: </span>}
            {conversation.preview}
          </span>
          <StatusTags conversation={conversation} />
          {unread > 0 && <span className="co-pill">{unread}</span>}
        </div>
      </div>
    </li>
  );
}

function StatusTags({ conversation }: { conversation: Conversation }) {
  const { order_status, order_payment, order_fulfillment } = conversation;
  const isPaid = order_payment === 'paid';
  return (
    <>
      {conversation.mode === 'human' && <span className="co-tag">Cần người</span>}
      {conversation.needs_staff_at && <span className="co-bk needs-staff">Cần nhân viên</span>}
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
  return (
    CHANNELS[channel] && (
      <span className={`co-ch ${channel}`}>
        <i className={`co-dot ${channel}`} />
        {CHANNELS[channel].label}
      </span>
    )
  );
}

interface RowAvatarProps {
  seed: string;
  isSelected: boolean;
  isUnread?: boolean;
  className?: string;
  children: ReactNode;
}

function RowAvatar({ seed, isSelected, isUnread, className, children }: RowAvatarProps) {
  return (
    <div
      className={['co-ravatar', isSelected && 'on', className].filter(Boolean).join(' ')}
      style={{ '--av': avatarColor(seed) } as CSSProperties}
    >
      {children}
      {isUnread && <i className="co-online" title="Có tin chưa đọc" />}
    </div>
  );
}
