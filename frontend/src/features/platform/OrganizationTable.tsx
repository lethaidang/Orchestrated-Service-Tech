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
  onRefresh: () => void;
}

export function OrganizationTable({ organizations, onRefresh }: OrganizationTableProps) {
  return (
    <section id="organizations" className="panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">CUSTOMER ACCOUNTS</p>
          <h2>Doanh nghiệp</h2>
          <p className="muted">Trạng thái workspace và gói dịch vụ hiện tại.</p>
        </div>
        <button className="button secondary" type="button" onClick={() => onRefresh()}>
          Làm mới
        </button>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Doanh nghiệp</th>
              <th>Chi nhánh</th>
              <th>Thành viên</th>
              <th>Gói</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {organizations?.map((organization) => (
              <tr key={organization.slug}>
                <td>
                  <strong>{organization.name}</strong>
                  <small style={{ color: '#71818d' }}>{organization.slug}</small>
                </td>
                <td>{organization.branches}</td>
                <td>{organization.members}</td>
                <td>
                  {organization.plan_name || '—'} ({organization.plan_code || '—'})
                </td>
                <td>
                  <span className={`pill${organization.subscription_status === 'past_due' ? ' warn' : ''}`}>
                    {organization.subscription_status || 'chưa có gói'}
                  </span>
                </td>
              </tr>
            )) ?? (
              <tr>
                <td colSpan={5} className="muted">
                  Đang tải…
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
