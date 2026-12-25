import { useRef } from 'react';
import { api } from '../../shared/api/client';
import { CopyButton } from '../../shared/ui/CopyButton';
import type { Notify } from '../../shared/ui/notice';
import { isWorkspaceAdmin, type Settings } from './types';
import { useSubmit } from './useTask';
import type { Workspace } from './useWorkspace';

interface SettingsPanelProps {
  workspace: Workspace;
  notify: Notify;
  onSaved: (settings: Settings) => void;
}

export function SettingsPanel({ workspace, notify, onSaved }: SettingsPanelProps) {
  const { settings, context } = workspace;
  const isAdmin = isWorkspaceAdmin(context.membership?.role);
  return (
    <>
      <div className="section-head">
        <div>
          <span className="eyebrow">STORE PROFILE</span>
          <h2>Thông tin cửa hàng &amp; website widget</h2>
          <p>Cấu hình này áp dụng cho chi nhánh đang được chọn trong ChatOS.</p>
        </div>
      </div>
      <StoreForm
        key={JSON.stringify(settings)}
        settings={settings}
        canEditOrigins={isAdmin}
        notify={notify}
        onSaved={onSaved}
      />
      {isAdmin && <BranchForm organizationId={context.organization.id} notify={notify} />}
      <WidgetEmbed publicKey={settings.public_api_key ?? ''} />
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
    <form className="form-card" onSubmit={onSubmit}>
      <div className="form-title">
        <strong>Thông tin chi nhánh đang chọn</strong>
        <span>Thiết lập theo từng địa điểm</span>
      </div>
      <div className="form-row">
        <label>
          Tên cửa hàng
          <input name="name" maxLength={120} required defaultValue={settings.name ?? ''} />
        </label>
        <label>
          Địa chỉ
          <input name="address" maxLength={240} required defaultValue={settings.address ?? ''} />
        </label>
      </div>
      <div className="form-row">
        <label>
          Giờ mở cửa
          <input name="open_time" type="time" required defaultValue={settings.open_time ?? ''} />
        </label>
        <label>
          Giờ đóng cửa
          <input name="close_time" type="time" required defaultValue={settings.close_time ?? ''} />
        </label>
        <label>
          Phí giao hàng (VND)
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
      <label>
        Website được phép nhúng Chat Widget
        <textarea
          name="allowed_origins"
          rows={3}
          placeholder={'https://example.com\nhttps://www.example.com'}
          disabled={!canEditOrigins}
          defaultValue={settings.allowed_origins?.join('\n') ?? ''}
        />
      </label>
      <p className="field-help">
        Mỗi dòng một origin HTTPS chính xác (không thêm đường dẫn). Chỉ Owner/Admin được thay đổi; để trống sẽ
        chặn widget trên trình duyệt khi chạy production.
      </p>
      <button type="submit" className="button button-primary" disabled={isBusy}>
        Lưu thông tin
      </button>
    </form>
  );
}

function BranchForm({ organizationId, notify }: { organizationId: string; notify: Notify }) {
  const { isBusy, onSubmit } = useSubmit(notify, async (form) => {
    const created = await api<{ id: string }>('/api/v1/tenant/properties', {
      method: 'POST',
      json: Object.fromEntries(new FormData(form)),
    });
    await api('/api/v1/tenant/switch-property', {
      method: 'POST',
      json: { organization_id: organizationId, property_id: created.id },
    });
    notify('Đã tạo chi nhánh. Đang chuyển không gian làm việc…');
    location.reload();
  });

  return (
    <form className="form-card" onSubmit={onSubmit}>
      <div className="form-title">
        <strong>Thêm chi nhánh</strong>
        <span>Áp dụng giới hạn theo gói</span>
      </div>
      <div className="form-row">
        <label>
          Tên chi nhánh
          <input name="name" maxLength={120} placeholder="Chi nhánh Quận 1" required />
        </label>
        <label>
          Mã URL (slug)
          <input
            name="slug"
            maxLength={63}
            pattern="[a-z0-9][a-z0-9\-]{1,62}"
            placeholder="chi-nhanh-quan-1"
            required
          />
        </label>
      </div>
      <label>
        Địa chỉ
        <input
          name="address"
          maxLength={240}
          placeholder="Số nhà, đường, phường, quận, tỉnh/thành"
          required
        />
      </label>
      <button type="submit" className="button button-primary" disabled={isBusy}>
        Tạo chi nhánh mới
      </button>
      <p className="field-help">Sau khi tạo, hệ thống sẽ chuyển phiên làm việc sang chi nhánh mới.</p>
    </form>
  );
}

function WidgetEmbed({ publicKey }: { publicKey: string }) {
  const codeInput = useRef<HTMLInputElement>(null);
  return (
    <div className="form-card">
      <div className="form-title">
        <strong>Website Chat Widget</strong>
        <span>Nhúng hộp chat lên website của cửa hàng</span>
      </div>
      <label>
        Public API key
        <input readOnly value={publicKey} />
      </label>
      <label>
        Mã nhúng
        <input
          ref={codeInput}
          readOnly
          value={`<script src="${location.origin}/widget.js" data-key="${publicKey}" defer></script>`}
        />
      </label>
      <CopyButton source={codeInput} className="button button-dark" label="Sao chép mã nhúng" />
      <p className="field-help">
        Public key chỉ dùng để định danh widget, không phải khóa đăng nhập nhân viên. Không đưa access token
        của Meta/Zalo vào trình duyệt.
      </p>
    </div>
  );
}
