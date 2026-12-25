import { formatNumber } from '../../shared/lib/format';
import { subscriptionStatus } from '../../shared/lib/subscription';
import { StatusPill } from '../../shared/ui/StatusPill';

export interface Organization {
  id: string;
  name: string;
  slug: string;
  branches: number;
  members: number;
  plan_name: string | null;
  plan_code: string | null;
  subscription_status: string | null;
}

interface OrganizationTableProps {
  organizations?: Organization[];
  isLoading: boolean;
  onRefresh: () => void;
}

export function OrganizationTable({ organizations, isLoading, onRefresh }: OrganizationTableProps) {
  return (
    <section id="organizations" className="card">
      <div className="card-head">
        <h2>Doanh nghiệp</h2>
        <button className="button secondary" type="button" disabled={isLoading} onClick={onRefresh}>
          {isLoading ? 'Đang tải…' : 'Làm mới'}
        </button>
      </div>
      {organizations?.length ? (
        <table>
          <thead>
            <tr>
              <th>Tên</th>
              <th>Chi nhánh</th>
              <th>Thành viên</th>
              <th>Gói</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {organizations.map((organization) => (
              <tr key={organization.id}>
                <td>
                  <strong>{organization.name}</strong>
                  <small>{organization.slug}</small>
                </td>
                <td data-label="Chi nhánh">{formatNumber(organization.branches)}</td>
                <td data-label="Thành viên">{formatNumber(organization.members)}</td>
                <td data-label="Gói">{organization.plan_name || 'Chưa có gói'}</td>
                <td data-label="Trạng thái">
                  <StatusPill {...subscriptionStatus(organization.subscription_status)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="muted">
          {organizations ? (
            <>
              Chưa có doanh nghiệp nào. <a href="#create">Tạo doanh nghiệp đầu tiên</a>
            </>
          ) : (
            'Danh sách sẽ hiện ở đây sau khi tải xong.'
          )}
        </p>
      )}
    </section>
  );
}
