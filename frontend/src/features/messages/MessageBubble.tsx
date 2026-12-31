import { formatClockTime, initialsOf } from '../../shared/lib/format';
import { GuestAvatar } from '../conversations/GuestAvatar';
import type { Conversation, Message } from '../inbox/types';
import { DeliveryStatus } from './DeliveryStatus';
import { isImageOnly, MessageAttachments } from './MessageAttachments';
import { MessageMenu } from './MessageMenu';
import { ReactionPicker, ReactionPills } from './Reactions';

interface MessageBubbleProps {
  message: Message;
  conversation: Conversation;
  showTools: boolean;
}

/** Dấu đánh thẻ của bản AI cũ còn sót trong tin đã lưu, không phải lời nhắn. */
const LEGACY_CARD_MARKS = /\[AI_(?:ITINERARY|FLASH_DEAL|VOICE_NOTE)\]/g;

export function MessageBubble({ message, conversation, showTools }: MessageBubbleProps) {
  const role = message.role === 'staff' || message.role === 'ai' ? message.role : 'guest';
  const sender = message.sender_name || 'Nhân viên';
  const isRecalled = Boolean(message.recalled_at);
  const hasReaction = !isRecalled && Boolean(message.reaction || message.guest_reaction);
  const className = [
    'co-msg',
    role,
    message.delivery_status === 'failed' && 'failed',
    isRecalled && 'recalled',
    hasReaction && 'reacted',
    showTools && 'tools',
    !isRecalled && isImageOnly(message) && 'image-only',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={className} data-id={message.id}>
      {role !== 'guest' && <span className="co-who">{role === 'ai' ? 'AI' : sender}</span>}
      <span className={`co-msg-av ${role}`}>
        {role === 'guest' && <GuestAvatar conversation={conversation} size={30} />}
        {role === 'staff' && initialsOf(sender)}
      </span>
      {isRecalled && 'Tin nhắn đã được thu hồi'}
      {message.content?.replace(LEGACY_CARD_MARKS, '').trim()}
      <MessageAttachments attachments={message.attachments} />
      {message.transcript && <small className="co-transcript">AI nghe được: “{message.transcript}”</small>}
      {message.translation_vi && (
        <small className="co-translation">🇻🇳 Bản dịch: {message.translation_vi}</small>
      )}
      <div className="co-meta">
        {message.edited_at && !isRecalled && <span>Đã chỉnh sửa</span>}
        <span>{formatClockTime(message.created_at)}</span>
        {role !== 'guest' && !isRecalled && (
          <DeliveryStatus message={message} conversationId={conversation.id} />
        )}
      </div>
      <MessageMenu message={message} conversation={conversation} />
      {!isRecalled && <ReactionPicker message={message} />}
      {hasReaction && <ReactionPills message={message} />}
    </div>
  );
}
