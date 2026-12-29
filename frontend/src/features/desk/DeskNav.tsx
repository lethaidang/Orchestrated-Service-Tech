import { useEffect, useState, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { LineIcon } from './deskIcons';
import { SECTIONS, type DeskSection } from './sections';

/** Các ứng dụng của Your Hearths. Hiện mới có ChatOS; ba cái còn lại chờ ra mắt nên chưa bấm được. */
const APPS = [
  { id: 'chatos', name: 'ChatOS' },
  { id: 'rotaos', name: 'RotaOS' },
  { id: 'pennyos', name: 'PennyOS' },
  { id: 'pilotos', name: 'PilotOS' },
] as const;

const line = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

/**
 * Cột dọc bên trái: mỗi khu có biểu tượng kèm chữ nhỏ bên dưới; rê chuột vào thì cả cột mở ra hiện hết tên.
 * Điện thoại: cột ẩn, nút ☰ trên thanh đầu trang mở ra.
 */
export function DeskNav({
  section,
  onSelect,
}: {
  section: DeskSection;
  onSelect: (next: DeskSection) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const current = SECTIONS.find((item) => item.id === section)?.label ?? '';

  // Tên website là Your Hearths (gom ChatOS, RotaOS, PennyOS, PilotOS); tab trình duyệt ghi khu đang mở.
  useEffect(() => {
    const before = document.title;
    document.title = `${current} | ChatOS | Your Hearths`;
    return () => {
      document.title = before;
    };
  }, [current]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setIsOpen(false);
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [isOpen]);

  const go = (event: MouseEvent, id: DeskSection) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    setIsOpen(false);
    onSelect(id);
  };

  const headerSlot = document.getElementById('khu-nav');
  return (
    <>
      {headerSlot &&
        createPortal(
          <div className="khu-nav">
            <p className="header-title">
              <img className="header-logo" src="/brand/your-hearths.png" alt="" width={506} height={160} />
              <strong>Your Hearths</strong>
              <span>ChatOS</span>
              <span>{current}</span>
            </p>
            <button
              type="button"
              className="side-toggle"
              aria-expanded={isOpen}
              aria-controls="app-side"
              onClick={() => setIsOpen((open) => !open)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path {...line} d="M4 7h16M4 12h16M4 17h16" />
              </svg>
              <span className="sr-only">Mở menu</span>
            </button>
          </div>,
          headerSlot,
        )}
      {createPortal(
        <>
          <nav id="app-side" className={`app-side${isOpen ? ' open' : ''}`} aria-label="Ứng dụng và các khu">
            <a className="side-brand" href="/" onClick={(event) => go(event, 'hop-thu')}>
              <img src="/brand/chatos-icon.png" alt="" width={36} height={36} />
              <span className="side-label">
                <strong>Your Hearths</strong>
                <small>Công cụ cho quán</small>
              </span>
            </a>
            <ul className="side-list">
              {APPS.map((app) =>
                app.id === 'chatos' ? (
                  <li key={app.id}>
                    <a
                      className="side-item is-app is-current"
                      data-app={app.id}
                      href="/"
                      aria-current="true"
                      onClick={(event) => go(event, 'hop-thu')}
                    >
                      <span className={`app-icon app-icon-${app.id}`} aria-hidden="true" />
                      <span className="side-label">{app.name}</span>
                    </a>
                  </li>
                ) : (
                  <li key={app.id}>
                    <button type="button" className="side-item is-app" data-app={app.id} aria-disabled="true">
                      <span className={`app-icon app-icon-${app.id}`} aria-hidden="true" />
                      <span className="side-label">
                        {app.name} <small>sắp có</small>
                      </span>
                    </button>
                  </li>
                ),
              )}
            </ul>
            <p className="side-heading">ChatOS</p>
            <ul className="side-list">
              {SECTIONS.map(({ id, label }) => (
                <li key={id}>
                  <a
                    className="side-item"
                    href={id === 'hop-thu' ? '/' : `/?khu=${id}`}
                    aria-current={id === section ? 'page' : undefined}
                    onClick={(event) => go(event, id)}
                  >
                    <LineIcon name={id} />
                    <span className="side-label">{label}</span>
                    <span className="side-cap" aria-hidden="true">
                      {label}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
            <a className="side-item side-bottom" href="/workspace">
              <LineIcon name="cai-dat" />
              <span className="side-label">Cài đặt quán</span>
              <span className="side-cap" aria-hidden="true">
                Cài đặt
              </span>
            </a>
          </nav>
          {isOpen && <div className="side-backdrop" onClick={() => setIsOpen(false)} />}
        </>,
        document.body,
      )}
    </>
  );
}
