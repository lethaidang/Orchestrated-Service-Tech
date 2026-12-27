import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SECTIONS, type DeskSection } from './sections';

/** Các ứng dụng của Your Hearths. Hiện mới có ChatOS; ba cái còn lại chờ ra mắt nên chưa bấm được. */
const APPS = [
  { id: 'chatos', name: 'ChatOS' },
  { id: 'rotaos', name: 'RotaOS' },
  { id: 'pennyos', name: 'PennyOS' },
  { id: 'pilotos', name: 'PilotOS' },
] as const;

function AppIcon({ id }: { id: string }) {
  return <span className={`app-icon app-icon-${id}`} aria-hidden="true" />;
}

/** Thanh trên cùng (chỗ #khu-nav trong index.html): 4 ứng dụng dạng biểu tượng, ChatOS mở danh sách khu. */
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
    <nav className="khu-nav" aria-label="Ứng dụng và các khu của quán">
      <div className="app-rail">
        <div className="khu-menu" ref={menu}>
          <button
            ref={button}
            type="button"
            className="app-pill is-current"
            aria-expanded={isOpen}
            aria-controls="khu-menu-list"
            aria-label="ChatOS: chọn khu"
            onClick={() => setIsOpen((open) => !open)}
          >
            <AppIcon id="chatos" />
            <span className="app-name">
              <span>ChatOS</span>
            </span>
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
        {APPS.slice(1).map((app) => (
          <button
            key={app.id}
            type="button"
            className="app-pill"
            aria-disabled="true"
            aria-label={`${app.name}: sắp ra mắt`}
            title={`${app.name}: sắp ra mắt`}
          >
            <AppIcon id={app.id} />
            <span className="app-name">
              <span>
                {app.name} <small>sắp có</small>
              </span>
            </span>
          </button>
        ))}
      </div>
      <a href="/workspace">Cài đặt quán</a>
    </nav>,
    slot,
  );
}
