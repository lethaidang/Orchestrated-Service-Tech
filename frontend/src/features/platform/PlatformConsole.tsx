import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api } from '../../shared/api/client';
import { logout } from '../../shared/api/logout';
import { errorMessage } from '../../shared/lib/errors';
import { Notice, useNotice } from '../../shared/ui/notice';
import { CreateOrganizationPanel } from './CreateOrganizationPanel';
import { OrganizationTable, type Organization } from './OrganizationTable';

interface Metrics {
  organizations: number;
  users: number;
  conversations: number;
  inbound_messages: number;
}

async function fetchOverview() {
  const [me, metrics, organizations] = await Promise.all([
    api<{ tenant?: { is_platform_admin?: boolean } }>('/api/v1/auth/me'),
    api<Metrics>('/api/v1/platform/metrics'),
    api<Organization[]>('/api/v1/platform/organizations'),
  ]);
  if (!me.tenant?.is_platform_admin) throw new Error('Tài khoản không có quyền quản trị nền tảng.');
  return { metrics, organizations };
}

const REDIRECT_DELAY_MS = 1800;

export function PlatformConsole() {
  const { notice, notify } = useNotice();
  const { data, error, refetch } = useQuery({ queryKey: ['platform-overview'], queryFn: fetchOverview });
  const metrics = data?.metrics;

  useEffect(() => {
    if (!error) return;
    notify(errorMessage(error), true);
    if (data) return;
    // Lần tải đầu đã lỗi nghĩa là không có quyền vào trang này.
    const timer = setTimeout(() => location.replace('/'), REDIRECT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [error, data, notify]);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/">
          <span className="brand-mark">C</span>
          <span>
            ChatOS<small>PLATFORM CONSOLE</small>
          </span>
        </a>
        <nav>
          <a className="active" href="#overview">
            Tổng quan
          </a>
          <a href="#organizations">Doanh nghiệp</a>
          <a href="#create">Tạo khách hàng</a>
        </nav>
        <div className="side-bottom">
          <span className="live-dot" /> Platform operations{' '}
          <button type="button" className="link-button" onClick={logout}>
            Đăng xuất
          </button>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div>
            <p className="eyebrow">SYSTEM / CONTROL PLANE</p>
            <h1>Platform overview</h1>
            <p className="muted">Quản trị khách hàng, thuê bao và tăng trưởng ChatOS.</p>
          </div>
          <a className="button secondary" href="/">
            Mở ChatOS
          </a>
        </header>
        <Notice notice={notice} />
        <section id="overview" className="stats-grid">
          <StatCard label="Doanh nghiệp hoạt động" value={metrics?.organizations} hint="Active workspaces" />
          <StatCard label="Tài khoản nhân viên" value={metrics?.users} hint="Provisioned users" />
          <StatCard label="Hội thoại" value={metrics?.conversations} hint="Across all tenants" />
          <StatCard label="Tin nhắn đến" value={metrics?.inbound_messages} hint="Inbound messages" />
        </section>
        <CreateOrganizationPanel notify={notify} onCreated={refetch} />
        <OrganizationTable organizations={data?.organizations} onRefresh={refetch} />
        <footer>ChatOS Platform · SaaS Control Plane · {new Date().getFullYear()}</footer>
      </main>
    </div>
  );
}

function StatCard({ label, value, hint }: { label: string; value?: number; hint: string }) {
  return (
    <article className="stat-card">
      <span>{label}</span>
      <strong>{value ?? '—'}</strong>
      <small>{hint}</small>
    </article>
  );
}
