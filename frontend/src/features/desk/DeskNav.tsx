import { createPortal } from 'react-dom';
import { SECTIONS, type DeskSection } from './sections';

/** Thanh chuyển khu, đặt trong thanh trên cùng của trang (chỗ #khu-nav trong index.html). */
export function DeskNav({
  section,
  onSelect,
}: {
  section: DeskSection;
  onSelect: (next: DeskSection) => void;
}) {
  const slot = document.getElementById('khu-nav');
  if (!slot) return null;
  return createPortal(
    <nav className="khu-nav" aria-label="Các khu của quán">
      {SECTIONS.map(({ id, label }) => (
        <a
          key={id}
          href={id === 'hop-thu' ? '/' : `/?khu=${id}`}
          aria-current={id === section ? 'page' : undefined}
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
            event.preventDefault();
            onSelect(id);
          }}
        >
          {label}
        </a>
      ))}
      <a href="/workspace">Cài đặt quán</a>
    </nav>,
    slot,
  );
}
