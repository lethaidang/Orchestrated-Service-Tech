import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api } from '../../shared/api/client';
import { logout } from '../../shared/api/logout';
import { errorMessage } from '../../shared/lib/errors';
import { formatNumber } from '../../shared/lib/format';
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
  const { notice, notify, dismiss } = useNotice();
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['platform-overview'],
    queryFn: fetchOverview,
  });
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
        <a href="/" aria-label="ChatOS, về hộp thư">
          <img className="logo" src="/brand/chatos-your-hearths.png" alt="" />
        </a>
        <nav aria-label="Các phần quản trị">
          <a href="#overview">Tổng quan</a>
          <a href="#organizations">Doanh nghiệp</a>
          <a href="#create">Tạo doanh nghiệp</a>
        </nav>
        <button type="button" className="logout" onClick={logout}>
          Đăng xuất
        </button>
      </aside>
      <main className="main">
        <header className="page-head">
          <h1>Quản trị nền tảng</h1>
          <div className="form-actions">
            <a className="button secondary" href="/">
              Mở hộp thư
            </a>
            <a className="button" href="#create">
              + Tạo doanh nghiệp
            </a>
          </div>
        </header>
        <Notice notice={notice} onDismiss={dismiss} />
        <section id="overview" className="card" aria-label="Tổng quan">
          <dl className="stats">
            <Stat label="Doanh nghiệp hoạt động" value={metrics?.organizations} />
            <Stat label="Tài khoản nhân viên" value={metrics?.users} />
            <Stat label="Hội thoại" value={metrics?.conversations} />
            <Stat label="Tin nhắn đến" value={metrics?.inbound_messages} />
          </dl>
        </section>
        <OrganizationTable
          organizations={data?.organizations}
          isLoading={isFetching}
          onRefresh={() => refetch()}
        />
        <CreateOrganizationPanel notify={notify} onCreated={refetch} />
      </main>
    </div>
  );
}

function Stat({ label, value }: { label: string; value?: number }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value === undefined ? '…' : formatNumber(value)}</dd>
    </div>
  );
}
