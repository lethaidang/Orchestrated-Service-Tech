import { api } from '../../shared/api/client';
import { formatNumber } from '../../shared/lib/format';
import type { Notify } from '../../shared/ui/notice';
import { isWorkspaceAdmin, type AiBudget } from './types';
import { useSubmit } from './useTask';
import type { Workspace } from './useWorkspace';

interface OverviewPanelProps {
  workspace: Workspace;
  notify: Notify;
  reloadAiBudget: () => Promise<unknown>;
  onAddBranch: () => void;
}

export function OverviewPanel({ workspace, notify, reloadAiBudget, onAddBranch }: OverviewPanelProps) {
  const { subscription, usage = {} } = workspace.context.billing;
  const limits = subscription.limits ?? {};
  return (
    <>
      <div className="section-head">
        <div>
          <span className="eyebrow">SUBSCRIPTION</span>
          <h2>Gói &amp; mức sử dụng</h2>
        </div>
        <span className="soft-tag">
          {subscription.trial_ends_at
            ? `Dùng thử đến ${new Date(subscription.trial_ends_at).toLocaleDateString('vi-VN')}`
            : subscription.status}
        </span>
      </div>
      <div className="usage-grid">
        <UsageCard
          label="Tin nhắn đến"
          used={usage.inbound_message}
          limit={limits.monthly_inbound_messages}
          hint="Đếm theo tháng dương lịch"
        />
        <UsageCard
          label="Lượt AI"
          used={usage.ai_credits ?? usage.ai_reply}
          limit={limits.monthly_ai_replies}
          hint="Mỗi lượt gọi AI được tính vào hạn mức"
        />
        <UsageCard
          label="Kênh đã kết nối"
          used={workspace.channels.length}
          limit={limits.channels}
          hint="Messenger, Instagram và Zalo OA"
        />
      </div>
      {isWorkspaceAdmin(workspace.context.membership?.role) && (
        <AiBudgetCard aiBudget={workspace.aiBudget} notify={notify} reload={reloadAiBudget} />
      )}
      <div className="section-head branch-heading">
        <div>
          <span className="eyebrow">LOCATIONS</span>
          <h2>Chi nhánh</h2>
        </div>
        <button type="button" className="button button-primary" onClick={onAddBranch}>
          + Thêm chi nhánh
        </button>
      </div>
      <div className="branch-list">
        {workspace.properties.map((property) => (
          <article key={property.id} className="branch">
            <span className="branch-icon">{property.is_primary ? '★' : '⌂'}</span>
            <div>
              <strong>{property.name}</strong>
              <small>
                {property.address}
                {property.is_primary && ' · Chi nhánh chính'}
              </small>
            </div>
          </article>
        ))}
      </div>
      <div className="note-card">
        <strong>Thanh toán &amp; nâng cấp</strong>
        <p>
          Gói hiện tại và usage đã được theo dõi. Kết nối cổng thanh toán thuê bao (PayOS/VNPay/Stripe) sẽ
          được bật sau khi cấu hình merchant credentials và webhook đối soát. Các thao tác đổi gói hiện do
          Platform Admin thực hiện.
        </p>
      </div>
    </>
  );
}

/** Hạn mức âm nghĩa là không giới hạn. */
function usagePercent(used: number, limit: number) {
  if (limit < 0) return 100;
  return limit ? Math.min(100, Math.max(0, (used / limit) * 100)) : 0;
}

interface UsageCardProps {
  label: string;
  used?: number;
  limit?: number;
  hint: string;
}

function UsageCard({ label, used = 0, limit = 0, hint }: UsageCardProps) {
  return (
    <div className="usage-card">
      <div className="usage-top">
        <span>{label}</span>
        <strong>
          {formatNumber(used)} / {formatNumber(limit)}
        </strong>
      </div>
      <div className="meter">
        <i style={{ width: `${usagePercent(Number(used), Number(limit))}%` }} />
      </div>
      <small>{hint}</small>
    </div>
  );
}

interface AiBudgetCardProps {
  aiBudget: AiBudget | null;
  notify: Notify;
  reload: () => Promise<unknown>;
}

function AiBudgetCard({ aiBudget, notify, reload }: AiBudgetCardProps) {
  const budget = aiBudget?.budget ?? {};
  const usage = aiBudget?.usage ?? {};
  const { isBusy, onSubmit } = useSubmit(notify, async (form) => {
    const fields = new FormData(form);
    const limit = String(fields.get('monthly_limit_usd') ?? '').trim();
    await api('/api/v1/tenant/ai-budget', {
      method: 'PUT',
      json: { monthly_limit_usd: limit ? Number(limit) : null, hard_limit: fields.has('hard_limit') },
    });
    await reload();
    notify('Đã cập nhật ngân sách chi phí AI.');
  });

  return (
    <section className="form-card ai-budget-card">
      <div className="form-title">
        <strong>Ngân sách chi phí AI</strong>
        <span>Ngân sách dùng chung toàn doanh nghiệp · USD / tháng</span>
      </div>
      <div className="ai-cost-line">
        <span>Chi phí ước tính tháng này</span>
        <strong>{aiBudget ? `$${Number(usage.estimated_cost_usd || 0).toFixed(4)}` : '$0.00'}</strong>
      </div>
      <p className="field-help">
        {aiBudget
          ? `${formatNumber(usage.operations)} lượt · ${formatNumber(usage.unpriced_operations)} lượt chưa định giá · ${formatNumber(usage.input_tokens)} input tokens · ${formatNumber(usage.output_tokens)} output tokens · ${formatNumber(usage.audio_bytes)} bytes audio. Chi phí là số ước tính; nếu chưa có bảng giá thì không được coi là 0 USD.`
          : 'Không tải được thống kê chi phí AI.'}
      </p>
      <form key={JSON.stringify(budget)} onSubmit={onSubmit}>
        <div className="form-row">
          <label>
            Giới hạn chi phí (USD / tháng)
            <input
              name="monthly_limit_usd"
              type="number"
              min="0.01"
              max="1000000"
              step="0.01"
              placeholder="Để trống nếu không đặt trần"
              defaultValue={budget.monthly_limit_usd == null ? '' : Number(budget.monthly_limit_usd)}
            />
          </label>
          <label className="check-label">
            <input name="hard_limit" type="checkbox" defaultChecked={budget.hard_limit === true} /> Chặn gọi
            AI khi chạm trần
          </label>
        </div>
        <p className="field-help">
          Chế độ chặn cứng yêu cầu cấu hình AI_MAX_REQUEST_COST_USD (mức dự trữ cho mỗi lần gọi model). Một
          câu trả lời AI có thể gọi model tối đa 5 vòng khi dùng công cụ, nên hệ thống dự trữ tối đa 5 lần mức
          này; dịch và phiên âm dự trữ 1 lần. Chi phí chưa có bảng giá sẽ được giữ ở trạng thái chưa xác định,
          không tự coi là 0 USD.
        </p>
        <button type="submit" className="button button-primary" disabled={isBusy}>
          Lưu ngân sách AI
        </button>
      </form>
    </section>
  );
}
