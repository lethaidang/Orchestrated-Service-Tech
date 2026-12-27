import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SECTIONS, type DeskSection } from './sections';

/** Thanh trên cùng (chỗ #khu-nav trong index.html): nút ChatOS gom các khu, và Cài đặt quán. */
export function DeskNav({
  section,
  onSelect,
}: {
  section: DeskSection;
  onSelect: (next: DeskSection) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const current = SECTIONS.find((item) => item.id === section)?.label ?? '';

  // Bấm ra ngoài hoặc Esc thì đóng danh sách.
  useEffect(() => {
    if (!isOpen) return;
    const onPointer = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setIsOpen(false);
      button.current?.focus();
    };
    addEventListener('pointerdown', onPointer);
    addEventListener('keydown', onKey);
    return () => {
      removeEventListener('pointerdown', onPointer);
      removeEventListener('keydown', onKey);
    };
  }, [isOpen]);

  const slot = document.getElementById('khu-nav');
  if (!slot) return null;
  return createPortal(
    <nav className="khu-nav" aria-label="Các khu của quán">
      <div className="khu-menu" ref={menu}>
        <button
          ref={button}
          type="button"
          className="khu-menu-button"
          aria-expanded={isOpen}
          aria-controls="khu-menu-list"
          onClick={() => setIsOpen((open) => !open)}
        >
          <span className="khu-menu-name">ChatOS</span>
          <span className="khu-menu-current">{current}</span>
          <svg className="khu-menu-caret" viewBox="0 0 12 12" aria-hidden="true">
            <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </button>
        <ul id="khu-menu-list" className="khu-menu-list" hidden={!isOpen}>
          {SECTIONS.map(({ id, label }) => (
            <li key={id}>
              <a
                href={id === 'hop-thu' ? '/' : `/?khu=${id}`}
                aria-current={id === section ? 'page' : undefined}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                  event.preventDefault();
                  setIsOpen(false);
                  onSelect(id);
                }}
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
      </div>
      <a href="/workspace">Cài đặt quán</a>
    </nav>,
    slot,
  );
}
