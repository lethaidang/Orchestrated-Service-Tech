const isSameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

function yesterdayOf(date: Date) {
  const yesterday = new Date(date);
  yesterday.setDate(date.getDate() - 1);
  return yesterday;
}

export { isSameDay };

export const formatClockTime = (value: string | Date) =>
  new Date(value).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

/** Giờ ở danh sách chat: hôm nay hiện giờ, hôm qua hiện chữ, cũ hơn hiện ngày. */
export function formatListTime(iso: string | null | undefined, now = new Date()) {
  if (!iso) return '';
  const date = new Date(iso);
  if (isSameDay(date, now)) return formatClockTime(date);
  if (isSameDay(date, yesterdayOf(now))) return 'Hôm qua';
  return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}

/** Vạch ngăn ngày trong khung tin nhắn. */
export function formatDayLabel(date: Date, now = new Date()) {
  if (isSameDay(date, now)) return 'Hôm nay';
  if (isSameDay(date, yesterdayOf(now))) return 'Hôm qua';
  return date.toLocaleDateString('vi-VN', { day: 'numeric', month: 'long', year: 'numeric' });
}

export const formatShortDateTime = (iso: string) =>
  new Date(iso).toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  });

export function formatDuration(totalSeconds: number) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function formatFileSize(bytes: number | string | null | undefined) {
  const size = Number(bytes) || 0;
  if (size > 1048576) return `${(size / 1048576).toFixed(1)} MB`;
  if (size > 1024) return `${Math.round(size / 1024)} KB`;
  return size ? `${size} B` : '';
}

export const formatNumber = (value: number | string | null | undefined) =>
  Number(value || 0).toLocaleString('vi-VN');

export const formatMoney = (value: number | string | null | undefined) => `${formatNumber(value)} ₫`;

export function initialsOf(name: string | null | undefined) {
  const letters = String(name || '?')
    .trim()
    .split(/\s+/)
    .map((word) => word[0])
    .join('');
  return letters.slice(0, 2).toUpperCase() || '?';
}
