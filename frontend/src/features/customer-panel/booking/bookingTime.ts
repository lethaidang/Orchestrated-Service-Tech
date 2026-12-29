// Giờ đặt bàn luôn tính theo giờ Việt Nam, dù máy nhân viên đặt múi giờ khác.
export const SHOP_TIME_ZONE = 'Asia/Ho_Chi_Minh';

const DAY_MS = 86_400_000;
const SLOT_MINUTES = 30;
const DEFAULT_TIME = '19:00';

const PERIODS = [
  { name: 'Sáng', from: 0, to: 11 * 60 },
  { name: 'Trưa', from: 11 * 60, to: 14 * 60 },
  { name: 'Chiều', from: 14 * 60, to: 17 * 60 },
  { name: 'Tối', from: 17 * 60, to: 24 * 60 },
];

/** Giữa trưa giờ Việt Nam, để cộng trừ ngày không lệch. */
const noonOf = (date: string) => new Date(`${date}T12:00:00+07:00`);

/** Ngày ở Việt Nam dạng YYYY-MM-DD. */
export const shopDate = (instant: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: SHOP_TIME_ZONE }).format(instant);

export const addDays = (date: string, days: number) =>
  shopDate(new Date(noonOf(date).getTime() + days * DAY_MS));

export const weekdayOf = (date: string) =>
  noonOf(date).toLocaleDateString('vi-VN', { timeZone: SHOP_TIME_ZONE, weekday: 'long' });

export const formatDayMonth = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

/** Thứ viết gọn: "T2"… "T7", "CN". */
export const shortWeekday = (date: string) => {
  const day = noonOf(date).getUTCDay();
  return day === 0 ? 'CN' : `T${day + 1}`;
};

function toMinutes(time: string) {
  const [hours, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

const toTime = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

const shopClock = (instant: Date) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: SHOP_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(instant);

/** Giờ nhận đặt trong giờ mở cửa, mỗi 30 phút. Hôm nay thì bỏ giờ đã qua. */
export function bookingSlots(date: string, openTime: string, closeTime: string, now: Date) {
  const earliest = date === shopDate(now) ? toMinutes(shopClock(now)) : -1;
  const slots: string[] = [];
  const first = Math.ceil(toMinutes(openTime) / SLOT_MINUTES) * SLOT_MINUTES;
  for (let minutes = first; minutes <= toMinutes(closeTime); minutes += SLOT_MINUTES)
    if (minutes > earliest) slots.push(toTime(minutes));
  return slots;
}

export const groupByPeriod = (slots: string[]) =>
  PERIODS.map(({ name, from, to }) => ({
    name,
    slots: slots.filter((slot) => toMinutes(slot) >= from && toMinutes(slot) < to),
  })).filter((period) => period.slots.length > 0);

/** Giữ giờ đã chọn nếu còn nhận; không thì gợi ý 19:00 hoặc giờ sớm nhất. */
export function resolveSlot(slots: string[], picked: string) {
  if (slots.includes(picked)) return picked;
  return slots.includes(DEFAULT_TIME) ? DEFAULT_TIME : (slots[0] ?? '');
}
