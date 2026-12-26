import { initialsOf } from '../../shared/lib/format';
import { CHANNELS, displayName } from '../inbox/labels';
import type { Conversation } from '../inbox/types';

// Mọi màu đều đủ đậm để chữ trắng đạt tương phản 4.5:1.
// Màu logo, bản đủ đậm: xanh bong bóng, xanh than, cam, xanh lá, vàng đậm.
const COLORS = ['#2a62b8', '#13294b', '#b8530f', '#2a7a34', '#1f4f9a', '#8a5a00', '#2f6f8f', '#3d5068'];

/** Màu nền cố định theo mã khách, để cùng một khách luôn cùng màu. */
export function avatarColor(seed: string) {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return COLORS[hash % COLORS.length];
}

/** Ảnh khách từ kênh chat, hoặc chữ viết tắt khi chưa có. */
export function GuestPicture({ conversation }: { conversation: Conversation }) {
  const { guest_avatar_url: url } = conversation;
  return url?.startsWith('https://') ? <img alt="" src={url} /> : initialsOf(displayName(conversation));
}

interface GuestAvatarProps {
  conversation: Conversation;
  size: number;
  showChannel?: boolean;
}

export function GuestAvatar({ conversation, size, showChannel }: GuestAvatarProps) {
  const channel = showChannel && CHANNELS[conversation.channel];
  return (
    <div
      className="co-avatar"
      style={{ background: avatarColor(conversation.id), width: size, height: size }}
    >
      <GuestPicture conversation={conversation} />
      {channel && (
        <span className={`co-badge ${conversation.channel}`} title={channel.label}>
          {channel.short}
        </span>
      )}
    </div>
  );
}
