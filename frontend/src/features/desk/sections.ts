// Các khu của trang nhân viên. Khu đang mở nằm trên địa chỉ trang (?khu=...) để tải lại hay gửi link vẫn đúng chỗ.
export type DeskSection = 'hop-thu' | 'don-hang' | 'dat-ban' | 'thuc-don' | 'bao-cao';

export const SECTIONS: { id: DeskSection; label: string }[] = [
  { id: 'hop-thu', label: 'Hộp thư' },
  { id: 'don-hang', label: 'Đơn hàng' },
  { id: 'dat-ban', label: 'Đặt bàn' },
  { id: 'thuc-don', label: 'Thực đơn' },
  { id: 'bao-cao', label: 'Báo cáo' },
];

export function sectionFromUrl(search = location.search): DeskSection {
  const value = new URLSearchParams(search).get('khu');
  return SECTIONS.some((section) => section.id === value) ? (value as DeskSection) : 'hop-thu';
}

export function writeSectionToUrl(section: DeskSection) {
  const url = new URL(location.href);
  if (section === 'hop-thu') url.searchParams.delete('khu');
  else url.searchParams.set('khu', section);
  history.pushState(null, '', url);
}

/** Một ngày theo giờ máy nhân viên: [0h, 0h hôm sau). */
export function dayRange(day: string) {
  const [year, month, date] = day.split('-').map(Number);
  const from = new Date(year, month - 1, date);
  const to = new Date(year, month - 1, date + 1);
  return { from: from.toISOString(), to: to.toISOString() };
}

export function toDayString(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function shiftDay(day: string, offset: number) {
  const [year, month, date] = day.split('-').map(Number);
  return toDayString(new Date(year, month - 1, date + offset));
}
