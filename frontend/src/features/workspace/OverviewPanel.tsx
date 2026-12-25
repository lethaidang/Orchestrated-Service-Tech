import { formatMoney, formatNumber } from '../../shared/lib/format';
import { subscriptionStatus } from '../../shared/lib/subscription';
import type { Notify } from '../../shared/ui/notice';
import { StatusPill } from '../../shared/ui/StatusPill';
import { AiBudgetCard } from './AiBudgetCard';
import { isFull, isUnlimited, planQuotas, type Quota } from './planLimits';
import { isWorkspaceAdmin, type Property } from './types';
import type { Workspace } from './useWorkspace';

interface OverviewPanelProps {
  workspace: Workspace;
  notify: Notify;
  reloadAiBudget: () => Promise<unknown>;
  onAddBranch: () => void;
}

export function OverviewPanel({ workspace, notify, reloadAiBudget, onAddBranch }: OverviewPanelProps) {
  const isAdmin = isWorkspaceAdmin(workspace.context.membership?.role);
  return (
    <>
      <PlanCard workspace={workspace} />
      <BranchesCard properties={workspace.properties} onAddBranch={isAdmin ? onAddBranch : undefined} />
      {isAdmin && <AiBudgetCard aiBudget={workspace.aiBudget} notify={notify} reload={reloadAiBudget} />}
    </>
  );
}

function PlanCard({ workspace }: { workspace: Workspace }) {
  const { subscription } = workspace.context.billing;
  const quotas = planQuotas(workspace);
  const isTrialing = subscription.status === 'trialing' && subscription.trial_ends_at;
  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>Gói {subscription.plan_name ?? 'dịch vụ'}</h2>
          <p className="muted">
            {formatMoney(subscription.price_monthly_vnd)} / tháng
            {isTrialing &&
              ` · Dùng thử đến ${new Date(subscription.trial_ends_at!).toLocaleDateString('vi-VN')}`}
          </p>
        </div>
        <StatusPill {...subscriptionStatus(subscription.status)} />
      </div>
      <div className="usage-grid">
        <Usage label="Tin nhắn đến tháng này" quota={quotas.messages} />
        <Usage label="Lượt AI tháng này" quota={quotas.aiReplies} />
        {quotas.seats && <Usage label="Nhân viên" quota={quotas.seats} />}
        <Usage label="Chi nhánh" quota={quotas.branches} />
        <Usage label="Kênh đã kết nối" quota={quotas.channels} />
      </div>
      <p className="help plan-help">Muốn đổi gói, hãy liên hệ quản trị viên ChatOS.</p>
    </section>
  );
}

function Usage({ label, quota }: { label: string; quota: Quota }) {
  const percent = quota.limit > 0 ? Math.min(100, (quota.used / quota.limit) * 100) : 0;
  return (
    <div className="usage">
      <div className="usage-top">
        <span>{label}</span>
        <strong>
          {formatNumber(quota.used)}{' '}
          <small>{isUnlimited(quota) ? 'không giới hạn' : `/ ${formatNumber(quota.limit)}`}</small>
        </strong>
      </div>
      {!isUnlimited(quota) && (
        <div className={`meter${isFull(quota) ? ' full' : ''}`}>
          <i style={{ width: `${percent}%` }} />
        </div>
      )}
    </div>
  );
}

interface BranchesCardProps {
  properties: Property[];
  /** Không truyền khi tài khoản không có quyền thêm chi nhánh. */
  onAddBranch?: () => void;
}

function BranchesCard({ properties, onAddBranch }: BranchesCardProps) {
  return (
    <section className="card">
      <div className="card-head">
        <h2>Chi nhánh</h2>
        {onAddBranch && (
          <button type="button" className="button secondary" onClick={onAddBranch}>
            + Thêm chi nhánh
          </button>
        )}
      </div>
      <ul className="branch-list">
        {properties.map((property) => (
          <li key={property.id} className="branch">
            <div>
              <strong>{property.name}</strong>
              <small>{property.address || 'Chưa có địa chỉ'}</small>
            </div>
            {property.is_primary && <span className="pill info">Chi nhánh chính</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
