import { useRef, useState } from 'react';
import { api } from '../../shared/api/client';
import { CopyButton } from '../../shared/ui/CopyButton';
import type { Notify } from '../../shared/ui/notice';
import { isWorkspaceAdmin, ROLE_LABELS, type Member, type Role } from './types';
import { useSubmit, useTask } from './useTask';
import type { Workspace } from './useWorkspace';

interface TeamPanelProps {
  workspace: Workspace;
  notify: Notify;
  reloadMembers: () => Promise<unknown>;
}

export function TeamPanel({ workspace, notify, reloadMembers }: TeamPanelProps) {
  const { members, context } = workspace;
  return (
    <>
      <div className="section-head">
        <div>
          <span className="eyebrow">ACCESS CONTROL</span>
          <h2>Nhân sự &amp; lời mời</h2>
          <p>Không có đăng ký công khai. Mỗi nhân viên chỉ tham gia bằng lời mời có thời hạn.</p>
        </div>
      </div>
      {isWorkspaceAdmin(context.membership?.role) && (
        <InviteMemberForm workspace={workspace} notify={notify} reloadMembers={reloadMembers} />
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Thành viên</th>
              <th>Vai trò</th>
              <th>Trạng thái</th>
              <th>Chi nhánh</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {!members?.length && (
              <tr>
                <td colSpan={5}>
                  {members ? 'Chưa có thành viên.' : 'Bạn không có quyền xem danh sách nhân sự.'}
                </td>
              </tr>
            )}
            {members?.map((member) => (
              <MemberRow
                key={`${member.id}:${member.role}:${member.status}`}
                member={member}
                actorRole={context.membership?.role}
                isSelf={member.user_id === context.user?.id}
                notify={notify}
                reloadMembers={reloadMembers}
              />
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function propertyScope(member: Member) {
  if (isWorkspaceAdmin(member.role)) return 'Toàn doanh nghiệp';
  return member.property_ids?.length ? `${member.property_ids.length} chi nhánh` : 'Chưa cấp chi nhánh';
}

const ROLES_BELOW_ADMIN: Role[] = ['manager', 'agent', 'viewer'];

interface MemberRowProps {
  member: Member;
  actorRole?: Role;
  isSelf: boolean;
  notify: Notify;
  reloadMembers: () => Promise<unknown>;
}

function MemberRow({ member, actorRole, isSelf, notify, reloadMembers }: MemberRowProps) {
  const [role, setRole] = useState(member.role);
  const [status, setStatus] = useState(member.status);
  const { isBusy, run } = useTask(notify);
  const canEdit =
    !isSelf && (actorRole === 'owner' || (actorRole === 'admin' && !isWorkspaceAdmin(member.role)));
  const roleOptions: Role[] =
    actorRole === 'owner' ? ['owner', 'admin', ...ROLES_BELOW_ADMIN] : ROLES_BELOW_ADMIN;

  const save = () =>
    run(async () => {
      await api(`/api/v1/tenant/members/${encodeURIComponent(member.id)}`, {
        method: 'PATCH',
        json: { role, status },
      });
      await reloadMembers();
      notify(`Đã cập nhật quyền của ${member.username}.`);
    });

  return (
    <tr>
      <td>
        {member.display_name || member.username} · @{member.username} · {member.email}
      </td>
      <td>{ROLE_LABELS[member.role] ?? member.role}</td>
      <td>{member.status}</td>
      <td>{propertyScope(member)}</td>
      <td>
        {canEdit ? (
          <>
            <select
              aria-label={`Vai trò ${member.username}`}
              value={role}
              onChange={(event) => setRole(event.target.value as Role)}
            >
              {roleOptions.map((option) => (
                <option key={option} value={option}>
                  {ROLE_LABELS[option]}
                </option>
              ))}
            </select>
            <select
              aria-label={`Trạng thái ${member.username}`}
              value={status}
              onChange={(event) => setStatus(event.target.value as Member['status'])}
            >
              <option value="active">Hoạt động</option>
              <option value="suspended">Tạm khóa</option>
              <option value="removed">Gỡ khỏi workspace</option>
            </select>
            <button type="button" className="button button-ghost" disabled={isBusy} onClick={save}>
              Lưu
            </button>
          </>
        ) : (
          '—'
        )}
      </td>
    </tr>
  );
}

function InviteMemberForm({ workspace, notify, reloadMembers }: TeamPanelProps) {
  const currentPropertyId = workspace.context.property.id;
  const [role, setRole] = useState('agent');
  const [propertyIds, setPropertyIds] = useState([currentPropertyId]);
  const [inviteUrl, setInviteUrl] = useState('');
  const inviteInput = useRef<HTMLInputElement>(null);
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
    notify(
      `Đã tạo lời mời cho ${result.email}. Hãy chia sẻ link một cách riêng tư; token chỉ hiển thị lần này.`,
    );
    await reloadMembers().catch(() => undefined);
  });

  return (
    <form className="form-card" onSubmit={onSubmit}>
      <div className="form-title">
        <strong>Mời thành viên mới</strong>
        <span>Link chỉ hiển thị một lần</span>
      </div>
      <div className="form-row">
        <label>
          Email nhân viên
          <input name="email" type="email" maxLength={254} placeholder="nhanvien@nhahang.vn" required />
        </label>
        <label>
          Vai trò
          <select value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="agent">Nhân viên</option>
            <option value="manager">Quản lý</option>
            <option value="admin">Quản trị doanh nghiệp</option>
            <option value="viewer">Chỉ xem</option>
          </select>
        </label>
      </div>
      <label>
        Chi nhánh được truy cập
        <select
          multiple
          size={3}
          aria-describedby="invite-property-help"
          disabled={isWorkspaceWide}
          value={isWorkspaceWide ? workspace.properties.map((property) => property.id) : propertyIds}
          onChange={(event) =>
            setPropertyIds(Array.from(event.target.selectedOptions, (option) => option.value))
          }
        >
          {workspace.properties.map((property) => (
            <option key={property.id} value={property.id}>
              {property.name + (property.is_primary ? ' · Chi nhánh chính' : '')}
            </option>
          ))}
        </select>
      </label>
      <p id="invite-property-help" className="field-help">
        {isWorkspaceWide
          ? 'Quản trị doanh nghiệp có quyền truy cập toàn bộ chi nhánh và cài đặt workspace.'
          : 'Giữ Ctrl/Cmd để chọn nhiều chi nhánh. Nếu không chọn, nhân viên chỉ được cấp quyền ở chi nhánh hiện tại.'}
      </p>
      <button type="submit" className="button button-primary" disabled={isBusy}>
        Tạo lời mời
      </button>
      <div className="invite-result" hidden={!inviteUrl}>
        <label>
          Liên kết tham gia
          <input ref={inviteInput} readOnly value={inviteUrl} />
        </label>
        <CopyButton key={inviteUrl} source={inviteInput} className="button button-dark" label="Sao chép" />
      </div>
    </form>
  );
}
