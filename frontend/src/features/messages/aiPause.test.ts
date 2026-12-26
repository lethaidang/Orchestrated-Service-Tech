import { expect, it } from 'vitest';
import { aiPauseRemaining } from './aiPause';

const NOW = Date.parse('2026-12-25T10:00:00Z');
const conversation = { mode: 'ai' as const, last_staff_at: null, ai_resumed_at: null, qr_sent: false };
const staffReplied = { ...conversation, last_staff_at: '2026-12-25T09:56:00Z' };

it('AI nhường nhân viên 10 phút sau tin cuối của nhân viên', () => {
  expect(aiPauseRemaining(conversation, NOW)).toBe(0);
  expect(aiPauseRemaining(staffReplied, NOW)).toBe(6 * 60_000);
  expect(aiPauseRemaining({ ...staffReplied, last_staff_at: '2026-12-25T09:40:00Z' }, NOW)).toBe(0);
});

it('gửi QR hoặc bấm "AI trả lời tiếp" thì không tính là tạm dừng', () => {
  expect(aiPauseRemaining({ ...staffReplied, qr_sent: true }, NOW)).toBe(0);
  expect(aiPauseRemaining({ ...staffReplied, ai_resumed_at: '2026-12-25T09:57:00Z' }, NOW)).toBe(0);
});

it('đã giao hẳn cho nhân viên thì không có giờ AI quay lại', () => {
  expect(aiPauseRemaining({ ...staffReplied, mode: 'human' }, NOW)).toBe(Infinity);
});
