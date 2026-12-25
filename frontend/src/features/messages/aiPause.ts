import type { Conversation } from '../inbox/types';

const PAUSE_MS = 10 * 60 * 1000;

type PauseInfo = Pick<Conversation, 'mode' | 'last_staff_at' | 'ai_resumed_at' | 'qr_sent'>;

/** AI còn nhường nhân viên bao lâu (ms). 0 là AI đang trả lời, Infinity là đã giao hẳn cho nhân viên. */
export function aiPauseRemaining(conversation: PauseInfo, now = Date.now()) {
  if (conversation.mode === 'human') return Infinity;
  // Gửi mã QR là bước bình thường của đơn hàng, không tính là nhân viên can thiệp.
  if (!conversation.last_staff_at || conversation.qr_sent) return 0;
  const lastStaffAt = Date.parse(conversation.last_staff_at);
  if (conversation.ai_resumed_at && Date.parse(conversation.ai_resumed_at) >= lastStaffAt) return 0;
  return Math.max(0, lastStaffAt + PAUSE_MS - now);
}
