import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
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

/** Biểu tượng nét mảnh cho từng khu, vẽ tay cho khớp nhau. */
const SECTION_ICONS: Record<DeskSection | 'cai-dat', ReactNode> = {
  'hop-thu': <path {...line} d="M4 5h16v11H9l-5 4V5zM8 10h8M8 13h5" />,
  'don-hang': <path {...line} d="M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6M9 16h3" />,
  'dat-ban': <path {...line} d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M8 14h3" />,
  'thuc-don': <path {...line} d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4zM5 17a3 3 0 0 1 3-3h11M9 8h6" />,
  'bao-cao': <path {...line} d="M4 20h16M7 16v-5M12 16V6M17 16v-8" />,
  'cai-dat': (
    <>
      <circle {...line} cx="12" cy="12" r="3" />
      <path
        {...line}
        d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"
      />
    </>
  ),
};

function LineIcon({ name }: { name: DeskSection | 'cai-dat' }) {
  return (
    <svg className="side-icon" viewBox="0 0 24 24" aria-hidden="true">
      {SECTION_ICONS[name]}
    </svg>
  );
}

/**
 * Máy tính: thanh trắng trên cùng chỉ có biểu tượng, rê chuột vào thì cả thanh trượt xuống hiện hết tên.
 * Điện thoại: thanh ẩn, nút ☰ mở danh sách dọc (cột #app-side).
 */
export function DeskNav({
  section,
  onSelect,
}: {
  section: DeskSection;
  onSelect: (next: DeskSection) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);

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
            <nav className="top-nav" aria-label="Ứng dụng và các khu">
              <a className="top-brand" href="/" onClick={(event) => go(event, 'hop-thu')}>
                <img src="/brand/chatos-icon.png" alt="" width={36} height={36} />
                <span>
                  <strong>Your Hearths</strong>
                  <small>Công cụ cho quán</small>
                </span>
              </a>
              <ul className="top-group" aria-label="Ứng dụng">
                {APPS.map((app) => (
                  <li key={app.id}>
                    {app.id === 'chatos' ? (
                      <a
                        className="top-item is-current"
                        data-app={app.id}
                        href="/"
                        aria-current="true"
                        onClick={(event) => go(event, 'hop-thu')}
                      >
                        <span className="top-tile">
                          <span className={`app-icon app-icon-${app.id}`} aria-hidden="true" />
                        </span>
                        <span className="top-label">{app.name}</span>
                      </a>
                    ) : (
                      <button type="button" className="top-item" data-app={app.id} aria-disabled="true">
                        <span className="top-tile">
                          <span className={`app-icon app-icon-${app.id}`} aria-hidden="true" />
                        </span>
                        <span className="top-label">
                          {app.name}
                          <small>sắp có</small>
                        </span>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              <span className="top-sep" aria-hidden="true" />
              <ul className="top-group" aria-label="Các khu của ChatOS">
                {SECTIONS.map(({ id, label }) => (
                  <li key={id}>
                    <a
                      className="top-item"
                      href={id === 'hop-thu' ? '/' : `/?khu=${id}`}
                      aria-current={id === section ? 'page' : undefined}
                      onClick={(event) => go(event, id)}
                    >
                      <span className="top-tile">
                        <LineIcon name={id} />
                      </span>
                      <span className="top-label">{label}</span>
                    </a>
                  </li>
                ))}
              </ul>
              <a className="top-item top-end" href="/workspace">
                <span className="top-tile">
                  <LineIcon name="cai-dat" />
                </span>
                <span className="top-label">Cài đặt quán</span>
              </a>
            </nav>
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
                  </a>
                </li>
              ))}
            </ul>
            <a className="side-item side-bottom" href="/workspace">
              <LineIcon name="cai-dat" />
              <span className="side-label">Cài đặt quán</span>
            </a>
          </nav>
          {isOpen && <div className="side-backdrop" onClick={() => setIsOpen(false)} />}
        </>,
        document.body,
      )}
    </>
  );
}
