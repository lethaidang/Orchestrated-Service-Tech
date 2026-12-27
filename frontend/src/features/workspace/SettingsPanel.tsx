import { useRef, type RefObject } from 'react';
import { api } from '../../shared/api/client';
import { CopyButton } from '../../shared/ui/CopyButton';
import type { Notify } from '../../shared/ui/notice';
import { LimitWarning } from './LimitWarning';
import { planQuotas } from './planLimits';
import { AiRulesCard, ShippersCard, ThemeCard } from './ShopStyleCards';
import { isWorkspaceAdmin, type Settings } from './types';
import { useSubmit } from './useTask';
import type { Workspace } from './useWorkspace';

interface SettingsPanelProps {
  workspace: Workspace;
  notify: Notify;
  onSaved: (settings: Settings) => void;
  /** Ô tên chi nhánh mới, để nút "Thêm chi nhánh" ở tab Tổng quan nhảy thẳng tới. */
  branchNameInput: RefObject<HTMLInputElement | null>;
}

export function SettingsPanel({ workspace, notify, onSaved, branchNameInput }: SettingsPanelProps) {
  const { settings, context } = workspace;
  const isAdmin = isWorkspaceAdmin(context.membership?.role);
  return (
    <>
      <StoreForm
        key={JSON.stringify(settings)}
        settings={settings}
        canEditOrigins={isAdmin}
        notify={notify}
        onSaved={onSaved}
      />
      <ThemeCard key={`theme-${settings.theme}`} settings={settings} notify={notify} onSaved={onSaved} />
      <AiRulesCard
        key={`rules-${JSON.stringify(settings.ai_rules)}`}
        settings={settings}
        notify={notify}
        onSaved={onSaved}
      />
      <ShippersCard
        key={`shippers-${JSON.stringify(settings.shippers ?? [])}`}
        settings={settings}
        notify={notify}
        onSaved={onSaved}
      />
      <WidgetEmbed publicKey={settings.public_api_key ?? ''} />
      {isAdmin && <BranchForm workspace={workspace} notify={notify} nameInput={branchNameInput} />}
    </>
  );
}

interface StoreFormProps {
  settings: Settings;
  canEditOrigins: boolean;
  notify: Notify;
  onSaved: (settings: Settings) => void;
}

function StoreForm({ settings, canEditOrigins, notify, onSaved }: StoreFormProps) {
  const { isBusy, onSubmit } = useSubmit(notify, async (form) => {
    const fields = Object.fromEntries(new FormData(form));
    onSaved(
      await api<Settings>('/api/v1/tenant/settings', {
        method: 'PUT',
        json: { ...fields, delivery_fee: Number(fields.delivery_fee) },
      }),
    );
    notify('Đã cập nhật thông tin cửa hàng.');
  });

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>Thông tin cửa hàng</h2>
          <p className="muted">Áp dụng cho chi nhánh bạn đang mở.</p>
        </div>
      </div>
      <form className="stack" onSubmit={onSubmit}>
        <div className="form-grid">
          <label className="field">
            Tên cửa hàng
            <input name="name" maxLength={120} required defaultValue={settings.name ?? ''} />
          </label>
          <label className="field">
            Địa chỉ
            <input name="address" maxLength={240} required defaultValue={settings.address ?? ''} />
          </label>
        </div>
        <div className="form-grid compact">
          <label className="field">
            Giờ mở cửa
            <input name="open_time" type="time" required defaultValue={settings.open_time ?? ''} />
          </label>
          <label className="field">
            Giờ đóng cửa
            <input name="close_time" type="time" required defaultValue={settings.close_time ?? ''} />
          </label>
          <label className="field">
            Phí giao hàng (₫)
            <input
              name="delivery_fee"
              type="number"
              min="0"
              max="10000000"
              step="1000"
              required
              defaultValue={settings.delivery_fee ?? ''}
            />
          </label>
        </div>
        <label className="field">
          Website được phép gắn khung chat
          <textarea
            name="allowed_origins"
            rows={3}
            placeholder={'https://example.com\nhttps://www.example.com'}
            disabled={!canEditOrigins}
            defaultValue={settings.allowed_origins?.join('\n') ?? ''}
            aria-describedby="origins-help"
          />
        </label>
        <p id="origins-help" className="help">
          {canEditOrigins
            ? 'Mỗi dòng một địa chỉ bắt đầu bằng https://, không kèm đường dẫn phía sau. Để trống thì khung chat sẽ không chạy trên website.'
            : 'Chỉ chủ sở hữu và quản trị viên được thay đổi danh sách này.'}
        </p>
        <div className="form-actions">
          <button type="submit" className="button" disabled={isBusy}>
            Lưu thông tin
          </button>
        </div>
      </form>
    </section>
  );
}

function WidgetEmbed({ publicKey }: { publicKey: string }) {
  const codeInput = useRef<HTMLInputElement>(null);
  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>Gắn khung chat vào website</h2>
          <p className="muted">Dán đoạn mã này vào cuối trang web, ngay trước thẻ đóng body.</p>
        </div>
      </div>
      <div className="stack">
        <div className="copy-row">
          <label className="field">
            Mã nhúng
            <input
              ref={codeInput}
              readOnly
              value={`<script src="${location.origin}/widget.js" data-key="${publicKey}" defer></script>`}
            />
          </label>
          <CopyButton source={codeInput} className="button" label="Sao chép mã" />
        </div>
        <p className="help">
          Khoá công khai của cửa hàng: {publicKey || 'chưa có'}. Khoá này để lộ trên website được, nhưng đừng
          đưa access token của Meta hay Zalo lên đó.
        </p>
      </div>
    </section>
  );
}

interface BranchFormProps {
  workspace: Workspace;
  notify: Notify;
  nameInput: RefObject<HTMLInputElement | null>;
}

function BranchForm({ workspace, notify, nameInput }: BranchFormProps) {
  const { isBusy, onSubmit } = useSubmit(notify, async (form) => {
    const created = await api<{ id: string }>('/api/v1/tenant/properties', {
      method: 'POST',
      json: Object.fromEntries(new FormData(form)),
    });
    await api('/api/v1/tenant/switch-property', {
      method: 'POST',
      json: { organization_id: workspace.context.organization.id, property_id: created.id },
    });
    notify('Đã tạo chi nhánh. Đang chuyển sang chi nhánh mới…');
    location.reload();
  });

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>Thêm chi nhánh</h2>
          <p className="muted">Sau khi tạo, bạn sẽ được chuyển sang chi nhánh mới.</p>
        </div>
      </div>
      <form className="stack" onSubmit={onSubmit}>
        <LimitWarning quota={planQuotas(workspace).branches} unit="chi nhánh" />
        <div className="form-grid">
          <label className="field">
            Tên chi nhánh
            <input
              ref={nameInput}
              name="name"
              maxLength={120}
              placeholder="Ví dụ: Chi nhánh Quận 1"
              required
            />
          </label>
          <label className="field">
            Mã chi nhánh (chữ thường không dấu, số, gạch ngang)
            <input
              name="slug"
              maxLength={63}
              pattern="[a-z0-9][a-z0-9\-]{1,62}"
              placeholder="chi-nhanh-quan-1"
              required
            />
          </label>
          <label className="field wide">
            Địa chỉ
            <input
              name="address"
              maxLength={240}
              placeholder="Số nhà, đường, phường, quận, tỉnh/thành"
              required
            />
          </label>
        </div>
        <div className="form-actions">
          <button type="submit" className="button" disabled={isBusy}>
            Tạo chi nhánh
          </button>
        </div>
      </form>
    </section>
  );
}
