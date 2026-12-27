import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { logout } from '../../shared/api/logout';
import { errorMessage } from '../../shared/lib/errors';
import { Notice, useNotice } from '../../shared/ui/notice';
import { ChannelsPanel } from './ChannelsPanel';
import { OverviewPanel } from './OverviewPanel';
import { SettingsPanel } from './SettingsPanel';
import { TeamPanel } from './TeamPanel';
import { useWorkspace } from './useWorkspace';

const TABS = [
  ['overview', 'Tổng quan'],
  ['team', 'Nhân sự'],
  ['channels', 'Kênh chat'],
  ['settings', 'Cửa hàng'],
] as const;
type Tab = (typeof TABS)[number][0];

/** Quay về đúng khu ChatOS vừa mở (Đơn hàng, Đặt bàn…), không có thì về Hộp thư. */
function backHref() {
  try {
    const from = new URL(document.referrer);
    if (from.origin === location.origin && from.pathname !== '/workspace') return from.pathname + from.search;
  } catch {
    // không có trang trước
  }
  return '/';
}

export function WorkspacePage() {
  const { notice, notify, dismiss } = useNotice();
  const { workspace, error, isFetching, reload, setSettings, reloadMembers, reloadChannels, reloadAiBudget } =
    useWorkspace();
  const [tab, setTab] = useState<Tab>('overview');
  const branchNameInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (error) notify(errorMessage(error), true);
  }, [error, notify]);

  const openBranchForm = () => {
    // Ô nhập chỉ focus được khi tab Cửa hàng đã hiện ra.
    flushSync(() => setTab('settings'));
    branchNameInput.current?.focus();
  };
  const panelClass = (name: Tab) => `panel${tab === name ? ' active' : ''}`;
  const context = workspace?.context;

  return (
    <>
      <header className="topbar">
        <a href="/" aria-label="ChatOS, về hộp thư">
          <img className="logo" src="/brand/chatos-your-hearths.png" alt="" />
        </a>
        <div className="top-actions">
          <a className="button" href="/">
            Hộp thư
          </a>
          <button type="button" className="button" onClick={logout}>
            Đăng xuất
          </button>
        </div>
      </header>
      <main className="main">
        <div className="hero">
          <div>
            <a className="back-link" href={backHref()}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path
                  d="M15 5l-7 7 7 7"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              Quay lại ChatOS
            </a>
            <h1>{context?.organization.name ?? 'Quản lý doanh nghiệp'}</h1>
            {context && <p className="muted">Đang mở: {context.property.name || 'Chi nhánh'}</p>}
          </div>
        </div>
        <Notice notice={notice} onDismiss={dismiss} />
        {workspace ? (
          <>
            <nav className="tabs" aria-label="Các phần quản lý">
              {TABS.map(([name, label]) => (
                <button
                  key={name}
                  type="button"
                  className={`tab${tab === name ? ' active' : ''}`}
                  aria-current={tab === name ? 'page' : undefined}
                  onClick={() => setTab(name)}
                >
                  {label}
                </button>
              ))}
            </nav>
            <div className={panelClass('overview')}>
              <OverviewPanel
                workspace={workspace}
                notify={notify}
                reloadAiBudget={reloadAiBudget}
                onAddBranch={openBranchForm}
              />
            </div>
            <div className={panelClass('team')}>
              <TeamPanel workspace={workspace} notify={notify} reloadMembers={reloadMembers} />
            </div>
            <div className={panelClass('channels')}>
              <ChannelsPanel workspace={workspace} notify={notify} reloadChannels={reloadChannels} />
            </div>
            <div className={panelClass('settings')}>
              <SettingsPanel
                workspace={workspace}
                notify={notify}
                onSaved={setSettings}
                branchNameInput={branchNameInput}
              />
            </div>
          </>
        ) : error && !isFetching ? (
          <div className="card empty">
            <p>Chưa tải được thông tin doanh nghiệp.</p>
            <button type="button" className="button" onClick={() => reload()}>
              Thử lại
            </button>
          </div>
        ) : (
          <p className="card empty">Đang tải thông tin doanh nghiệp…</p>
        )}
      </main>
    </>
  );
}
