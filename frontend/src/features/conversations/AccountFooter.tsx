import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../shared/api/client';
import { logout } from '../../shared/api/logout';
import { errorMessage } from '../../shared/lib/errors';
import { initialsOf } from '../../shared/lib/format';

interface Membership {
  organization_id: string;
  organization_name: string;
  property_id: string;
  property_name: string;
}

interface Tenant extends Partial<Membership> {
  role?: string;
  memberships?: Membership[];
}

interface Me {
  user: { name: string; username?: string; email?: string; is_platform_admin?: boolean };
  tenant?: Tenant;
}

const MANAGER_ROLES = ['owner', 'admin', 'manager'];

export function AccountFooter({ isSignedIn, isLive }: { isSignedIn: boolean; isLive: boolean }) {
  // Bản chạy thử dùng mã demo, không có tài khoản thật: API trả 401 và chân cột giữ chữ mặc định.
  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: () => api<Me>('/api/v1/auth/me', { ignoreUnauthorized: true }),
    enabled: isSignedIn,
  });
  const user = me?.user;
  const tenant = me?.tenant;
  const connectionLabel = isLive ? 'Đang nhận tin trực tiếp' : 'Đang kết nối lại…';
  return (
    <div className="co-foot">
      <div className="co-me">{user ? initialsOf(user.name) : 'LT'}</div>
      <div className="co-me-info">
        <strong>{user?.name ?? 'Nhân viên'}</strong>
        <small>{user ? user.username || user.email : 'Tài khoản nhân viên'}</small>
        {tenant && <TenantName tenant={tenant} />}
        {MANAGER_ROLES.includes(tenant?.role ?? '') && (
          <a className="co-platform-link" href="/workspace">
            Quản lý doanh nghiệp ↗
          </a>
        )}
        {user?.is_platform_admin && (
          <a className="co-platform-link" href="/platform">
            Quản trị nền tảng ↗
          </a>
        )}
      </div>
      <span
        className={`co-live${isLive ? ' on' : ''}`}
        role="img"
        aria-label={connectionLabel}
        title={connectionLabel}
      />
      {user && (
        <button type="button" className="co-logout" onClick={logout}>
          Đăng xuất
        </button>
      )}
    </div>
  );
}

function TenantName({ tenant }: { tenant: Tenant }) {
  const { memberships = [], organization_name, property_name } = tenant;
  if (memberships.length > 1) return <PropertySelect tenant={tenant} memberships={memberships} />;
  if (!organization_name) return null;
  return (
    <small className="co-tenant-name">
      {organization_name}
      {property_name && property_name !== organization_name && ` · ${property_name}`}
    </small>
  );
}

const membershipKey = (item: Partial<Membership>) => `${item.organization_id}|${item.property_id}`;

function PropertySelect({ tenant, memberships }: { tenant: Tenant; memberships: Membership[] }) {
  const [isSwitching, setIsSwitching] = useState(false);
  const switchProperty = async (key: string) => {
    const [organization_id, property_id] = key.split('|');
    setIsSwitching(true);
    try {
      await api('/api/v1/tenant/switch-property', { method: 'POST', json: { organization_id, property_id } });
      location.reload(); // mọi dữ liệu trên trang đều thuộc chi nhánh cũ
    } catch (error) {
      window.alert(`Không thể chuyển chi nhánh. ${errorMessage(error)}`);
      setIsSwitching(false);
    }
  };
  return (
    <select
      className="co-tenant-select"
      aria-label="Chọn doanh nghiệp hoặc chi nhánh"
      value={membershipKey(tenant)}
      disabled={isSwitching}
      onChange={(event) => switchProperty(event.target.value)}
    >
      {memberships.map((item) => (
        <option key={membershipKey(item)} value={membershipKey(item)}>
          {item.organization_name} · {item.property_name}
        </option>
      ))}
    </select>
  );
}
