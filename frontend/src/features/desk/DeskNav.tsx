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
 * Cột dọc bên trái: tên ứng dụng ở đầu, Hộp thư, vạch ngăn, các khu còn lại, "Tất cả ứng dụng"; đáy là hàng biểu tượng.
 * Bình thường thu gọn chỉ còn biểu tượng; đưa chuột vào thì mở ra đủ tên.
 * Điện thoại: cột ẩn, nút ☰ trên thanh đầu trang mở ra.
 */
export function DeskNav({
  section,
  onSelect,
  onSearch,
}: {
  section: DeskSection;
  onSelect: (next: DeskSection) => void;
  onSearch: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [areAppsOpen, setAreAppsOpen] = useState(false);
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

  const sectionItem = ({ id, label }: (typeof SECTIONS)[number]) => (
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
  );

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
              <span className="side-maker">
                <img src="/brand/chatos-icon.png" alt="" width={36} height={36} />
                <span className="side-label">Your Hearths</span>
              </span>
              <strong className="side-label">ChatOS</strong>
            </a>
            <ul className="side-list">{SECTIONS.slice(0, 1).map(sectionItem)}</ul>
            <ul className="side-list side-main">
              {SECTIONS.slice(1).map(sectionItem)}
              <li>
                <button
                  type="button"
                  className="side-item"
                  aria-expanded={areAppsOpen}
                  aria-controls="side-apps"
                  onClick={() => setAreAppsOpen((open) => !open)}
                >
                  <svg className="side-icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path {...line} d="M4 6h16M4 12h16M4 18h16" />
                  </svg>
                  <span className="side-label">Tất cả ứng dụng</span>
                </button>
                <ul id="side-apps" className="side-list side-apps" hidden={!areAppsOpen}>
                  {APPS.map((app) =>
                    app.id === 'chatos' ? (
                      <li key={app.id}>
                        <a
                          className="side-item is-app is-current"
                          data-app={app.id}
                          href="/"
                          title={app.name}
                          aria-current="true"
                          onClick={(event) => go(event, 'hop-thu')}
                        >
                          <span className={`app-icon app-icon-${app.id}`} aria-hidden="true" />
                          <span className="side-label">{app.name}</span>
                        </a>
                      </li>
                    ) : (
                      <li key={app.id}>
                        <button
                          type="button"
                          className="side-item is-app"
                          data-app={app.id}
                          title={`${app.name}: sắp có`}
                          aria-disabled="true"
                        >
                          <span className={`app-icon app-icon-${app.id}`} aria-hidden="true" />
                          <span className="side-label">
                            {app.name} <small>sắp có</small>
                          </span>
                        </button>
                      </li>
                    ),
                  )}
                </ul>
              </li>
            </ul>
            <div className="side-tools">
              <a className="side-tool" href="/workspace" title="Cài đặt quán" aria-label="Cài đặt quán">
                <LineIcon name="cai-dat" />
              </a>
              <button
                type="button"
                className="side-tool"
                title="Tìm cuộc trò chuyện"
                aria-label="Tìm trong hộp thư"
                onClick={() => {
                  setIsOpen(false);
                  onSearch();
                }}
              >
                <svg className="side-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <circle {...line} cx="11" cy="11" r="7" />
                  <path {...line} d="m20 20-4-4" />
                </svg>
              </button>
            </div>
          </nav>
          {isOpen && <div className="side-backdrop" onClick={() => setIsOpen(false)} />}
        </>,
        document.body,
      )}
    </>
  );
}
