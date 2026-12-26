// Mảnh dùng chung của các khu: đầu khu, chọn ngày, và ba trạng thái đang tải / trống / lỗi.
import type { ReactNode } from 'react';
import { errorMessage } from '../../shared/lib/errors';
import { shiftDay, toDayString } from './sections';

export function DeskHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="desk-head">
      <h1 id="desk-title">{title}</h1>
      <div className="desk-tools">{children}</div>
    </header>
  );
}

export function DayPicker({ day, onChange }: { day: string; onChange: (day: string) => void }) {
  const today = toDayString(new Date());
  const quick = [
    { label: 'Hôm qua', value: shiftDay(today, -1) },
    { label: 'Hôm nay', value: today },
    { label: 'Ngày mai', value: shiftDay(today, 1) },
  ];
  return (
    <div className="desk-day" role="group" aria-label="Chọn ngày">
      {quick.map(({ label, value }) => (
        <button
          key={value}
          type="button"
          className="desk-seg"
          aria-pressed={day === value}
          onClick={() => onChange(value)}
        >
          {label}
        </button>
      ))}
      <input
        className="desk-date"
        type="date"
        aria-label="Ngày khác"
        value={day}
        onChange={(event) => event.target.value && onChange(event.target.value)}
      />
    </div>
  );
}

export function Filter<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string; count?: number }[];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className="desk-filter" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className="desk-seg"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
          {option.count !== undefined && <span className="desk-count">{option.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function LoadingRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="desk-loading" role="status" aria-label="Đang tải">
      {Array.from({ length: rows }, (_, index) => (
        <span key={index} className="desk-skeleton" />
      ))}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="desk-empty">
      <p className="desk-empty-title">{title}</p>
      {children && <p>{children}</p>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div className="desk-empty desk-error" role="alert">
      <p className="desk-empty-title">Không tải được dữ liệu</p>
      <p>{errorMessage(error)}</p>
      <button type="button" className="desk-button" onClick={onRetry}>
        Thử lại
      </button>
    </div>
  );
}

/** Món trong đơn, gọn một dòng: "2 Phở bò tái, 1 Trà đào". */
export function itemsLine(items: { name?: string; qty?: number }[] | null | undefined) {
  return (items || []).map((item) => `${item.qty ?? 1} ${item.name ?? ''}`.trim()).join(', ');
}
