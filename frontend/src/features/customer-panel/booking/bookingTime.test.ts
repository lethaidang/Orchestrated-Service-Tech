import { describe, expect, it } from 'vitest';
import { addDays, bookingSlots, groupByPeriod, resolveSlot, shopDate } from './bookingTime';

// 18:10 ngày 31/12 ở Việt Nam.
const NOW = new Date('2026-12-31T11:10:00Z');

describe('giờ đặt bàn', () => {
  it('tính ngày theo giờ Việt Nam', () => {
    expect(shopDate(new Date('2026-12-31T17:30:00Z'))).toBe('2027-01-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('hôm nay bỏ giờ đã qua, ngày khác đủ giờ mở cửa', () => {
    expect(bookingSlots('2026-12-31', '07:00', '20:00', NOW)).toEqual(['18:30', '19:00', '19:30', '20:00']);
    expect(bookingSlots('2027-01-01', '07:15', '08:30', NOW)).toEqual(['07:30', '08:00', '08:30']);
    expect(bookingSlots('2026-12-31', '07:00', '18:00', NOW)).toEqual([]);
  });

  it('chia theo buổi, bỏ buổi trống', () => {
    expect(groupByPeriod(['10:30', '11:00', '19:00'])).toEqual([
      { name: 'Sáng', slots: ['10:30'] },
      { name: 'Trưa', slots: ['11:00'] },
      { name: 'Tối', slots: ['19:00'] },
    ]);
  });

  it('giữ giờ đã chọn nếu còn nhận, không thì gợi ý', () => {
    expect(resolveSlot(['18:30', '19:00'], '18:30')).toBe('18:30');
    expect(resolveSlot(['18:30', '19:00'], '12:00')).toBe('19:00');
    expect(resolveSlot(['20:00'], '12:00')).toBe('20:00');
    expect(resolveSlot([], '12:00')).toBe('');
  });
});
