import type { BookingDraft } from './booking/bookingDraft';
import type { CartItem, OrderOptions } from './usePanelDraft';

/*
 * "✦ Tích hợp" lần sau: so ba bản — AI đọc lần trước (before), trên panel bây giờ (mine), AI đọc lần này (next).
 * Khách không đổi thì giữ phần trên panel, kể cả chỗ lễ tân đã sửa. Khách đổi ô nào thì chỉ ô đó đổi theo.
 * Cả khách và lễ tân cùng đổi một ô: bấm nút hoặc khách đã chốt (guestWins) thì số phần, cách nhận, giờ, số người theo khách;
 * tự chạy thì giữ của lễ tân. Chữ lễ tân tự gõ (ghi chú) không bao giờ mất, ý mới của khách được nối thêm.
 */
interface Merged<T> {
  value: T;
  /** Bản AI đọc để so lần sau; ô chưa theo khách thì giữ mốc cũ, lần bấm nút sau vẫn còn thấy. */
  before: T;
  changes: string[];
}

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim();
const same = (a: string, b: string) => plain(a) === plain(b);

function mergeNote(before: string, mine: string, next: string) {
  if (same(before, next) || !next) return mine;
  if (!mine || same(mine, before)) return next;
  return plain(mine).includes(plain(next)) ? mine : `${mine}, ${next}`;
}

export function mergeCart(
  before: CartItem[],
  mine: CartItem[],
  next: CartItem[],
  guestWins: boolean,
): Merged<CartItem[]> {
  const find = (list: CartItem[], id: string) => list.find((line) => line.menu_item_id === id);
  const ids = new Set([...mine, ...next, ...before].map((line) => line.menu_item_id));
  const value: CartItem[] = [];
  const read: CartItem[] = [];
  const changes: string[] = [];
  for (const id of ids) {
    const [old, line, wanted] = [find(before, id), find(mine, id), find(next, id)];
    const [oldQty, lineQty, wantedQty] = [old?.qty ?? 0, line?.qty ?? 0, wanted?.qty ?? 0];
    // Chưa từng đọc món này mà lễ tân đã chọn sẵn: đó là số lễ tân chọn, không phải khách đổi ý.
    const isFollowed = lineQty === oldQty || (guestWins && old !== undefined);
    const qty = oldQty === wantedQty || !isFollowed ? lineQty : wantedQty;
    const item = (wanted ?? line ?? old)!;
    const note = mergeNote(old?.note ?? '', line?.note ?? '', wanted?.note ?? '');
    if (qty) value.push({ ...item, qty, note: note || undefined });
    const mark = isFollowed || lineQty === wantedQty ? wanted : old;
    if (mark) read.push(mark);
    if (qty && !lineQty) changes.push(`thêm ${qty} ${item.name}`);
    else if (!qty && lineQty) changes.push(`bỏ ${item.name}`);
    else if (qty !== lineQty) changes.push(`${item.name} ${lineQty} → ${qty} phần`);
    if (qty && lineQty && !same(note, line?.note ?? '')) changes.push(`${item.name}: ${note}`);
  }
  return { value, before: read, changes };
}

/** Ô khách chưa nói tới (rỗng) thì không xoá phần đang có, trừ ô trong `clearable`: AI đọc lại mà không còn là khách đã rút. */
function mergeFields<T extends object>(
  before: T,
  mine: T,
  next: T,
  guestWins: boolean,
  notes: (keyof T)[],
  describe: (field: keyof T, value: T) => string,
  clearable: (keyof T)[] = [],
): Merged<T> {
  const value = { ...mine };
  const read = { ...before };
  const changes: string[] = [];
  for (const field of Object.keys(next) as (keyof T)[]) {
    if (next[field] === before[field] || (next[field] === '' && !clearable.includes(field))) continue;
    if (notes.includes(field)) {
      value[field] = mergeNote(String(before[field]), String(mine[field]), String(next[field])) as T[keyof T];
    } else if (mine[field] === before[field] || mine[field] === next[field] || guestWins)
      value[field] = next[field];
    else continue;
    read[field] = next[field];
    if (value[field] !== mine[field]) changes.push(describe(field, value));
  }
  return { value, before: read, changes };
}

const WAY_LABEL = { delivery: 'giao tận nơi', takeaway: 'mang về', dine_in: 'ăn tại quán', '': '' };
const dayMonth = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

export const mergeOptions = (
  before: OrderOptions,
  mine: OrderOptions,
  next: OrderOptions,
  guestWins: boolean,
  canClearTime: boolean,
) =>
  mergeFields(
    before,
    mine,
    next,
    guestWins,
    ['note', 'allergy'],
    (field, value) => {
      if (field === 'way') return WAY_LABEL[value.way];
      if (field === 'time') return value.time ? `lúc ${value.time}` : 'làm ngay, không hẹn giờ';
      if (field === 'date') return value.date ? `ngày ${dayMonth(value.date)}` : 'trong hôm nay';
      return `ghi chú “${value[field]}”`;
    },
    canClearTime ? ['date', 'time'] : [],
  );

export const mergeBooking = (
  before: BookingDraft,
  mine: BookingDraft,
  next: BookingDraft,
  guestWins: boolean,
) =>
  mergeFields(before, mine, next, guestWins, ['note'], (field, value) => {
    if (field === 'people') return `bàn ${value.people} người`;
    if (field === 'time') return `đến lúc ${value.time}`;
    if (field === 'date') return `đến ngày ${dayMonth(value.date)}`;
    return field === 'area' ? `khu ${value.area}` : `yêu cầu “${value.note}”`;
  });
