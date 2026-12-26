import { useRef, useState } from 'react';
import { api } from '../../shared/api/client';
import { CopyButton } from '../../shared/ui/CopyButton';
import type { Notify } from '../../shared/ui/notice';
import { LimitWarning } from './LimitWarning';
import { planQuotas } from './planLimits';
import type { Property } from './types';
import { useSubmit } from './useTask';
import type { Workspace } from './useWorkspace';

interface InviteMemberFormProps {
  workspace: Workspace;
  notify: Notify;
  reloadMembers: () => Promise<unknown>;
}

export function InviteMemberForm({ workspace, notify, reloadMembers }: InviteMemberFormProps) {
  const currentPropertyId = workspace.context.property.id;
  const [role, setRole] = useState('agent');
  const [propertyIds, setPropertyIds] = useState([currentPropertyId]);
  const [inviteUrl, setInviteUrl] = useState('');
  const isWorkspaceWide = role === 'admin';

  const { isBusy, onSubmit } = useSubmit(notify, async (form) => {
    const result = await api<{ email: string; accept_path: string }>('/api/v1/tenant/invitations', {
      method: 'POST',
      json: {
        email: new FormData(form).get('email'),
        role,
        property_ids: isWorkspaceWide ? [] : propertyIds,
      },
    });
    setInviteUrl(`${location.origin}${result.accept_path}`);
    form.reset();
    setRole('agent');
    setPropertyIds([currentPropertyId]);
    notify(`Đã tạo lời mời cho ${result.email}. Hãy sao chép liên kết và gửi riêng cho người này.`);
    await reloadMembers().catch(() => undefined);
  });

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>Mời thành viên</h2>
          <p className="muted">Nhân viên tham gia bằng liên kết riêng, không có đăng ký công khai.</p>
        </div>
      </div>
      <form className="stack" onSubmit={onSubmit}>
        <LimitWarning quota={planQuotas(workspace).seats} unit="chỗ nhân viên" />
        <div className="form-grid">
          <label className="field">
            Email nhân viên
            <input name="email" type="email" maxLength={254} placeholder="nhanvien@nhahang.vn" required />
          </label>
          <label className="field">
            Vai trò
            <select value={role} onChange={(event) => setRole(event.target.value)}>
              <option value="agent">Nhân viên</option>
              <option value="manager">Quản lý</option>
              <option value="admin">Quản trị doanh nghiệp</option>
              <option value="viewer">Chỉ xem</option>
            </select>
          </label>
        </div>
        {isWorkspaceWide ? (
          <p className="help">Quản trị doanh nghiệp vào được tất cả chi nhánh và phần cài đặt.</p>
        ) : (
          <BranchChoices properties={workspace.properties} selected={propertyIds} onChange={setPropertyIds} />
        )}
        <div className="form-actions">
          <button type="submit" className="button" disabled={isBusy}>
            Tạo lời mời
          </button>
        </div>
      </form>
      {inviteUrl && <InviteLink key={inviteUrl} url={inviteUrl} />}
    </section>
  );
}

interface BranchChoicesProps {
  properties: Property[];
  selected: string[];
  onChange: (ids: string[]) => void;
}

function BranchChoices({ properties, selected, onChange }: BranchChoicesProps) {
  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((other) => other !== id) : [...selected, id]);
  return (
    <fieldset>
      <legend className="field-label">Chi nhánh được vào</legend>
      {properties.map((property) => (
        <label key={property.id} className="check">
          <input
            type="checkbox"
            checked={selected.includes(property.id)}
            onChange={() => toggle(property.id)}
          />
          {property.name}
          {property.is_primary && <small>Chi nhánh chính</small>}
        </label>
      ))}
      {!selected.length && (
        <p className="help">Nếu không chọn, nhân viên chỉ vào được chi nhánh bạn đang mở.</p>
      )}
    </fieldset>
  );
}

function InviteLink({ url }: { url: string }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="copy-result">
      <div className="copy-row">
        <label className="field">
          Liên kết tham gia
          <input ref={input} readOnly value={url} />
        </label>
        <CopyButton source={input} className="button" label="Sao chép" />
      </div>
      <p className="help">Liên kết chỉ hiện một lần và chỉ dùng được một lần. Đừng đăng ở nơi công khai.</p>
    </div>
  );
}
