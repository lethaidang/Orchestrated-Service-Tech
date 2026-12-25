import type { Notify } from '../../shared/ui/notice';
import { InviteMemberForm } from './InviteMemberForm';
import { MemberRow } from './MemberRow';
import { isWorkspaceAdmin } from './types';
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
      <section className="card">
        <div className="card-head">
          <h2>Thành viên</h2>
        </div>
        {members?.length ? (
          <table>
            <thead>
              <tr>
                <th>Tên</th>
                <th>Vai trò</th>
                <th>Trạng thái</th>
                <th>Chi nhánh</th>
                <th>Thay đổi</th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => (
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
        ) : (
          <p className="empty">
            {members ? 'Chưa có thành viên.' : 'Bạn không có quyền xem danh sách nhân sự.'}
          </p>
        )}
      </section>
      {isWorkspaceAdmin(context.membership?.role) && (
        <InviteMemberForm workspace={workspace} notify={notify} reloadMembers={reloadMembers} />
      )}
    </>
  );
}
