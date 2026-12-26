import { api } from '../../shared/api/client';
import { formatNumber } from '../../shared/lib/format';
import type { Notify } from '../../shared/ui/notice';
import type { AiBudget } from './types';
import { useSubmit } from './useTask';

interface AiBudgetCardProps {
  aiBudget: AiBudget | null;
  notify: Notify;
  reload: () => Promise<unknown>;
}

export function AiBudgetCard({ aiBudget, notify, reload }: AiBudgetCardProps) {
  const budget = aiBudget?.budget ?? {};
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
    <section className="card">
      <div className="card-head">
        <div>
          <h2>Ngân sách AI</h2>
          <p className="muted">Dùng chung cho cả doanh nghiệp, tính theo tháng.</p>
        </div>
      </div>
      <AiCost aiBudget={aiBudget} />
      <form key={JSON.stringify(budget)} className="budget-form" onSubmit={onSubmit}>
        <label className="field">
          Mức trần mỗi tháng (USD)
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
        <label className="check">
          <input name="hard_limit" type="checkbox" defaultChecked={budget.hard_limit === true} />
          Dừng AI khi chạm trần
        </label>
        <details>
          <summary>Dừng AI hoạt động thế nào?</summary>
          <p className="help">
            Trước mỗi lần gọi AI, hệ thống giữ trước một khoản chi phí để không vượt trần, nên AI có thể dừng
            sớm hơn mức bạn đặt. Người quản trị máy chủ cần khai báo khoản này bằng biến
            AI_MAX_REQUEST_COST_USD thì mới bật được.
          </p>
        </details>
        <div className="form-actions">
          <button type="submit" className="button" disabled={isBusy}>
            Lưu ngân sách
          </button>
        </div>
      </form>
    </section>
  );
}

function AiCost({ aiBudget }: { aiBudget: AiBudget | null }) {
  if (!aiBudget) return <p className="notice warn">Chưa tải được chi phí AI. Hãy tải lại trang.</p>;
  const usage = aiBudget.usage ?? {};
  const unpriced = Number(usage.unpriced_operations || 0);
  return (
    <>
      <p className="muted">Chi phí ước tính tháng này</p>
      <p className="cost">${Number(usage.estimated_cost_usd || 0).toFixed(4)}</p>
      {unpriced > 0 && (
        <p className="help">
          Chưa gồm {formatNumber(unpriced)} lượt chưa có bảng giá, chi phí thật có thể cao hơn.
        </p>
      )}
      <details>
        <summary>Xem chi tiết sử dụng</summary>
        <p className="help">
          {formatNumber(usage.operations)} lượt gọi, {formatNumber(usage.input_tokens)} token vào,{' '}
          {formatNumber(usage.output_tokens)} token ra, {formatNumber(usage.audio_bytes)} byte âm thanh.
        </p>
      </details>
    </>
  );
}
