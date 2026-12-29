// Các khu của trang nhân viên. Khu đang mở nằm trên địa chỉ trang (?khu=...) để tải lại hay gửi link vẫn đúng chỗ.
export type DeskSection = 'hop-thu' | 'don-hang' | 'dat-ban' | 'thuc-don' | 'bao-cao';

export const SECTIONS: { id: DeskSection; label: string }[] = [
  { id: 'hop-thu', label: 'Hộp thư' },
  { id: 'don-hang', label: 'Đơn hàng' },
  { id: 'dat-ban', label: 'Đặt bàn' },
  { id: 'thuc-don', label: 'Thực đơn' },
  { id: 'bao-cao', label: 'Báo cáo' },
];

/** Link mở đúng một đơn / lượt đặt bàn: ?khu=don-hang&ngay=2026-12-29&ma=DON-ABC. */
export const deskLink = (section: DeskSection, day: string, code: string) =>
  `/?khu=${section}&ngay=${day}&ma=${encodeURIComponent(code)}`;

/** Ngày và mã cần mở khi vào khu từ link (panel chat); không có thì hôm nay, không tô dòng nào. */
export function deskFocusFromUrl(search = location.search) {
  const params = new URLSearchParams(search);
  const day = params.get('ngay') ?? '';
  return {
    day: /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : toDayString(new Date()),
    code: params.get('ma') ?? '',
  };
}

/** Mở khu trong trang (không tải lại): InboxApp nghe popstate để đổi khu. */
export function openDeskLink(
  event: Pick<MouseEvent, 'metaKey' | 'ctrlKey' | 'shiftKey' | 'button' | 'preventDefault'>,
  href: string,
) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
  event.preventDefault();
  history.pushState(null, '', href);
  dispatchEvent(new PopStateEvent('popstate'));
}

export function sectionFromUrl(search = location.search): DeskSection {
  const value = new URLSearchParams(search).get('khu');
  return SECTIONS.some((section) => section.id === value) ? (value as DeskSection) : 'hop-thu';
}

export function writeSectionToUrl(section: DeskSection) {
  const url = new URL(location.href);
  url.searchParams.delete('ngay');
  url.searchParams.delete('ma');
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
