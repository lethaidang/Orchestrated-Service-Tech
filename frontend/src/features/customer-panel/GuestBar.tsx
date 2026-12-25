import { useQuery } from '@tanstack/react-query';
import { CHANNELS, displayName } from '../inbox/labels';
import { conversationsQuery } from '../inbox/queries';
import type { StatusChip } from './statusChips';
import type { ProfileValues } from './useGuestProfile';

/** Tên Việt: lấy chữ đầu của hai từ cuối ("Nguyễn Văn An" thành "VA"). */
const guestInitials = (name: string) =>
  name
    .split(/\s+/)
    .slice(-2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();

interface GuestBarProps {
  conversationId: string | null;
  values: ProfileValues;
  chip: StatusChip;
}

export function GuestBar({ conversationId, values, chip }: GuestBarProps) {
  const { data: conversations } = useQuery(conversationsQuery);
  const conversation = conversations?.find((row) => row.id === conversationId);
  const name = values.full_name.trim();
  const channel = conversation && (CHANNELS[conversation.channel]?.label ?? conversation.channel);
  const details = [channel, conversation && displayName(conversation), values.phone];
  return (
    <div className="co-guest-bar">
      <span className="co-g-avatar">{name ? guestInitials(name) : '?'}</span>
      <div className="co-g-text">
        <strong className="co-g-name">{name || 'Khách chưa có tên'}</strong>
        <small className="co-g-sub">{details.filter(Boolean).join(' · ')}</small>
      </div>
      <span className={`co-chip-status ${chip.tone}`} title={chip.title} hidden={!conversationId}>
        {chip.text}
      </span>
    </div>
  );
}
