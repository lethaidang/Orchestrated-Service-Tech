import { useState } from 'react';
import { api } from '../../shared/api/client';
import type { StatusLabel } from '../../shared/lib/subscription';
import type { Notify } from '../../shared/ui/notice';
import { StatusPill } from '../../shared/ui/StatusPill';
import { isWorkspaceAdmin, ROLE_LABELS, type Member, type Role } from './types';
import { useTask } from './useTask';

const MEMBER_STATUS: Record<Member['status'], StatusLabel> = {
  active: { label: 'Đang làm việc', tone: 'ok' },
  suspended: { label: 'Tạm khoá', tone: 'warn' },
  removed: { label: 'Đã gỡ', tone: 'bad' },
};
const STATUS_ACTIONS: Record<Member['status'], string> = {
  active: 'Đang làm việc',
  suspended: 'Tạm khoá',
  removed: 'Gỡ khỏi doanh nghiệp',
};
const ROLES_BELOW_ADMIN: Role[] = ['manager', 'agent', 'viewer'];

function propertyScope(member: Member) {
  if (isWorkspaceAdmin(member.role)) return 'Tất cả chi nhánh';
  return member.property_ids?.length ? `${member.property_ids.length} chi nhánh` : 'Chưa cấp chi nhánh';
}

interface MemberRowProps {
  member: Member;
  actorRole?: Role;
  isSelf: boolean;
  notify: Notify;
  reloadMembers: () => Promise<unknown>;
}

export function MemberRow({ member, actorRole, isSelf, notify, reloadMembers }: MemberRowProps) {
  const canEdit =
    !isSelf && (actorRole === 'owner' || (actorRole === 'admin' && !isWorkspaceAdmin(member.role)));
  return (
    <tr>
      <td>
        <strong>
          {member.display_name || member.username}
          {isSelf && ' (bạn)'}
        </strong>
        <small>{member.email}</small>
        <small>@{member.username}</small>
      </td>
      <td data-label="Vai trò">{ROLE_LABELS[member.role] ?? member.role}</td>
      <td data-label="Trạng thái">
        <StatusPill {...MEMBER_STATUS[member.status]} />
      </td>
      <td data-label="Chi nhánh">{propertyScope(member)}</td>
      <td>
        {canEdit ? (
          <MemberActions
            member={member}
            roles={actorRole === 'owner' ? ['owner', 'admin', ...ROLES_BELOW_ADMIN] : ROLES_BELOW_ADMIN}
            notify={notify}
            reloadMembers={reloadMembers}
          />
        ) : (
          <span className="help">Không thể thay đổi</span>
        )}
      </td>
    </tr>
  );
}

interface MemberActionsProps {
  member: Member;
  roles: Role[];
  notify: Notify;
  reloadMembers: () => Promise<unknown>;
}

function MemberActions({ member, roles, notify, reloadMembers }: MemberActionsProps) {
  const [role, setRole] = useState(member.role);
  const [status, setStatus] = useState(member.status);
  const { isBusy, run } = useTask(notify);
  const isUnchanged = role === member.role && status === member.status;

  const save = () => {
    const isRemoving = status === 'removed' && member.status !== 'removed';
    const name = member.display_name || member.username;
    if (isRemoving && !confirm(`Gỡ ${name} khỏi doanh nghiệp? Người này sẽ không vào được hộp thư nữa.`))
      return;
    void run(async () => {
      await api(`/api/v1/tenant/members/${encodeURIComponent(member.id)}`, {
        method: 'PATCH',
        json: { role, status },
      });
      await reloadMembers();
      notify(`Đã cập nhật ${name}.`);
    });
  };

  return (
    <div className="member-actions">
      <select
        className="control"
        aria-label={`Vai trò của ${member.username}`}
        value={role}
        onChange={(event) => setRole(event.target.value as Role)}
      >
        {roles.map((option) => (
          <option key={option} value={option}>
            {ROLE_LABELS[option]}
          </option>
        ))}
      </select>
      <select
        className="control"
        aria-label={`Trạng thái của ${member.username}`}
        value={status}
        onChange={(event) => setStatus(event.target.value as Member['status'])}
      >
        {Object.entries(STATUS_ACTIONS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="button secondary"
        aria-label={`Lưu thay đổi của ${member.username}`}
        disabled={isBusy || isUnchanged}
        onClick={save}
      >
        Lưu
      </button>
    </div>
  );
}
