import { useEffect, useState } from 'react';
import { logout } from '../../shared/api/logout';
import { errorMessage } from '../../shared/lib/errors';
import { formatNumber } from '../../shared/lib/format';
import { Notice, useNotice } from '../../shared/ui/notice';
import { ChannelsPanel } from './ChannelsPanel';
import { OverviewPanel } from './OverviewPanel';
import { SettingsPanel } from './SettingsPanel';
import { TeamPanel } from './TeamPanel';
import { useWorkspace, type Workspace } from './useWorkspace';

const TABS = [
  ['overview', 'Tổng quan'],
  ['team', 'Nhân sự'],
  ['channels', 'Kết nối kênh'],
  ['settings', 'Cửa hàng'],
] as const;
type Tab = (typeof TABS)[number][0];

export function WorkspacePage() {
  const { notice, notify } = useNotice();
  const { workspace, error, setSettings, reloadMembers, reloadChannels, reloadAiBudget } = useWorkspace();
  const [tab, setTab] = useState<Tab>('overview');

  useEffect(() => {
    if (error) notify(errorMessage(error), true);
  }, [error, notify]);

  const panelClass = (name: Tab) => `panel${tab === name ? ' active' : ''}`;

  return (
    <div className="shell">
      <header className="topbar">
        <a className="brand" href="/">
          <span className="brand-mark">C</span>
          <span>
            ChatOS <small>WORKSPACE</small>
          </span>
        </a>
        <div className="top-actions">
          <a className="back-link" href="/">
            ← Hộp thư
          </a>
          <button type="button" className="button button-ghost" onClick={logout}>
            Đăng xuất
          </button>
        </div>
      </header>
      <main className="main">
        <Hero workspace={workspace} />
        <Notice notice={notice} />
        <Stats workspace={workspace} />
        <nav className="tabs" aria-label="Workspace sections">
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
        {workspace && (
          <>
            <section className={panelClass('overview')}>
              <OverviewPanel
                workspace={workspace}
                notify={notify}
                reloadAiBudget={reloadAiBudget}
                onAddBranch={() => setTab('settings')}
              />
            </section>
            <section className={panelClass('team')}>
              <TeamPanel workspace={workspace} notify={notify} reloadMembers={reloadMembers} />
            </section>
            <section className={panelClass('channels')}>
              <ChannelsPanel workspace={workspace} notify={notify} reloadChannels={reloadChannels} />
            </section>
            <section className={panelClass('settings')}>
              <SettingsPanel workspace={workspace} notify={notify} onSaved={setSettings} />
            </section>
          </>
        )}
        <footer className="footer">
          <span>ChatOS Workspace</span>
          <span>Business operations · Secure by design</span>
        </footer>
      </main>
    </div>
  );
}

const PLAN_STATUS: Record<string, string> = { trialing: 'Đang dùng thử', active: 'Đang hoạt động' };

function Hero({ workspace }: { workspace: Workspace | null }) {
  const context = workspace?.context;
  return (
    <section className="hero">
      <div>
        <span className="eyebrow">BUSINESS CONTROL CENTER</span>
        <h1>{context?.organization.name ?? 'Workspace của bạn'}</h1>
        <p>
          {context
            ? `${context.property.name || 'Chi nhánh'} · ${context.property.slug || ''}`
            : 'Đang tải thông tin doanh nghiệp…'}
        </p>
      </div>
      <div className="hero-status">
        <span className="status-dot" />
        <span>
          {context
            ? (PLAN_STATUS[context.billing.subscription.status] ?? 'Cần kiểm tra gói')
            : 'Đang tải gói dịch vụ'}
        </span>
      </div>
    </section>
  );
}

function Stats({ workspace }: { workspace: Workspace | null }) {
  const subscription = workspace?.context.billing.subscription;
  const limits = subscription?.limits ?? {};
  const usage = workspace?.context.billing.usage ?? {};
  return (
    <section className="stats" aria-label="Tổng quan gói dịch vụ">
      <Stat
        label="Gói hiện tại"
        value={subscription?.plan_name}
        hint={subscription && `${formatNumber(subscription.price_monthly_vnd)} ₫ / tháng`}
      />
      <Stat
        label="Thành viên"
        value={workspace?.members && formatNumber(workspace.members.length)}
        hint={workspace && `Giới hạn ${formatNumber(limits.seats)} nhân viên`}
      />
      <Stat
        label="Chi nhánh"
        value={workspace && formatNumber(workspace.properties.length)}
        hint={workspace && `Giới hạn ${formatNumber(limits.branches)} chi nhánh`}
      />
      <Stat
        label="Tin nhắn tháng này"
        value={workspace && formatNumber(usage.inbound_message)}
        hint={workspace && `Giới hạn ${formatNumber(limits.monthly_inbound_messages)} tin/tháng`}
      />
    </section>
  );
}

interface StatProps {
  label: string;
  value?: string | null;
  hint?: string | null;
}

function Stat({ label, value, hint }: StatProps) {
  return (
    <article className="stat">
      <span>{label}</span>
      <strong>{value || '—'}</strong>
      <small>{hint || '—'}</small>
    </article>
  );
}
