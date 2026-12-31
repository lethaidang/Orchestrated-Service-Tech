import { expect, it } from 'vitest';
import { EMPTY_BOOKING } from './booking/bookingDraft';
import { mergeBooking, mergeCart, mergeOptions } from './followGuest';
import { EMPTY_ORDER_OPTIONS } from './usePanelDraft';

const pho = (qty: number, note?: string) => ({ menu_item_id: 'pho', name: 'Phở', price: 65000, qty, note });
const tra = (qty: number, note?: string) => ({
  menu_item_id: 'tra',
  name: 'Trà đào',
  price: 45000,
  qty,
  note,
});
const flan = (qty: number) => ({ menu_item_id: 'flan', name: 'Bánh flan', price: 25000, qty });
const lines = (cart: { name: string; qty: number }[]) => cart.map((x) => `${x.qty} ${x.name}`);

it('khách thêm, đổi số, bỏ món: giỏ đổi đúng chỗ đó và báo từng chỗ', () => {
  const r = mergeCart([pho(1), flan(1)], [pho(1), flan(1)], [pho(2), tra(1)], true);
  expect(lines(r.value)).toEqual(['2 Phở', '1 Trà đào']);
  expect(r.changes).toEqual(['Phở 1 → 2 phần', 'bỏ Bánh flan', 'thêm 1 Trà đào']);
});

it('lễ tân sửa một món, khách đổi món khác: giữ chỗ lễ tân sửa', () => {
  const r = mergeCart([pho(1), tra(1)], [pho(3, 'ít bánh'), tra(1)], [pho(1), tra(2)], true);
  expect(lines(r.value)).toEqual(['3 Phở', '2 Trà đào']);
  expect(r.value[0].note).toBe('ít bánh');
});

it('lễ tân đã xoá món mà khách không nhắc lại: không tự hiện lại; món lễ tân thêm tay thì còn', () => {
  expect(lines(mergeCart([pho(1), tra(1)], [tra(1), flan(1)], [pho(1), tra(2)], true).value)).toEqual([
    '2 Trà đào',
    '1 Bánh flan',
  ]);
});

it('cùng một món cả hai đều đổi: bấm nút thì theo khách; tự chạy thì giữ của lễ tân và lần bấm sau vẫn thấy', () => {
  const auto = mergeCart([pho(1)], [pho(2)], [pho(3)], false);
  expect(lines(auto.value)).toEqual(['2 Phở']);
  expect(lines(mergeCart(auto.before, auto.value, [pho(3)], true).value)).toEqual(['3 Phở']);
});

it('bấm hai lần liền không đổi thêm gì', () => {
  const first = mergeCart([pho(1)], [pho(1)], [pho(2), tra(1)], true);
  const again = mergeCart(first.before, first.value, [pho(2), tra(1)], true);
  expect(again.value).toEqual(first.value);
  expect(again.changes).toEqual([]);
});

it('ghi chú: khách đổi thì đổi theo; lễ tân đã tự gõ thì nối thêm, không mất chữ', () => {
  expect(mergeCart([tra(1, 'ít đá')], [tra(1, 'ít đá')], [tra(1, 'không đá')], true).value[0].note).toBe(
    'không đá',
  );
  expect(mergeCart([tra(1, 'ít đá')], [tra(1, 'ly giấy')], [tra(1, 'không đá')], true).value[0].note).toBe(
    'ly giấy, không đá',
  );
});

it('cách nhận, giờ, đặt bàn: chỉ ô khách đổi mới đổi', () => {
  const before = { ...EMPTY_ORDER_OPTIONS, way: 'takeaway' as const, time: '18:00' };
  const mine = { ...before, note: 'Gói kỹ' };
  const next = { ...before, way: 'delivery' as const };
  const r = mergeOptions(before, mine, next, true, true);
  expect(r.value).toEqual({ ...mine, way: 'delivery' });
  expect(r.changes).toEqual(['giao tận nơi']);
  expect(mergeOptions(before, mine, { ...before, time: '' }, true, true).value.time).toBe('');
  expect(mergeOptions(before, mine, { ...before, time: '' }, true, false).value.time).toBe('18:00');

  const table = { ...EMPTY_BOOKING, date: '2027-01-05', time: '19:00', people: 4 };
  const moved = mergeBooking(
    table,
    { ...table, area: 'Sân vườn' },
    { ...table, time: '20:00', people: 6 },
    true,
  );
  expect(moved.value).toEqual({ ...table, area: 'Sân vườn', time: '20:00', people: 6 });
});
