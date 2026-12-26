import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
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

// Dòng tài khoản cuối danh sách; bấm vào → menu: tên, chi nhánh, trạng thái kết nối, Đăng xuất.
export function AccountFooter({ isSignedIn, isLive }: { isSignedIn: boolean; isLive: boolean }) {
  // Bản chạy thử dùng mã demo, không có tài khoản thật: API trả 401 và chân cột giữ chữ mặc định.
  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: () => api<Me>('/api/v1/auth/me', { ignoreUnauthorized: true }),
    enabled: isSignedIn,
  });
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const footRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    // bấm ra ngoài menu thì đóng
    const close = (event: MouseEvent) => {
      const foot = footRef.current;
      if (foot?.open && !foot.contains(event.target as Node)) foot.open = false;
    };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);
  const user = me?.user;
  const tenant = me?.tenant;
  const handle = user ? (user.username ? `@${user.username}` : user.email) : 'Tài khoản nhân viên';
  const initials = user ? initialsOf(user.name) : 'LT';
  const connectionLabel = isLive ? 'Đang nhận tin trực tiếp' : 'Đang kết nối lại…';
  return (
    <details
      className="co-foot"
      ref={footRef}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && footRef.current?.open) {
          footRef.current.open = false;
          footRef.current.querySelector('summary')?.focus();
        }
      }}
    >
      <summary className="co-foot-sum" title="Tài khoản">
        <div className="co-me">{initials}</div>
        <div className="co-me-info">
          <strong>{user?.name ?? 'Nhân viên'}</strong>
          <small>{handle}</small>
        </div>
        <span
          className={`co-live${isLive ? ' on' : ''}`}
          role="img"
          aria-label={connectionLabel}
          title={connectionLabel}
        />
        <span className="co-foot-caret">⌃</span>
      </summary>
      <div className="co-acct">
        <div className="co-acct-head">
          <div className="co-me">{initials}</div>
          <div className="co-me-info">
            <strong>{user?.name ?? 'Nhân viên'}</strong>
            <small>{user ? handle : 'Bản chạy thử · mã nhân viên chung'}</small>
            {user?.email && user.username && <small>{user.email}</small>}
          </div>
        </div>
        {tenant && <TenantName tenant={tenant} />}
        <div className={`co-acct-live${isLive ? ' on' : ''}`}>{connectionLabel}</div>
        {user && (
          <button
            type="button"
            className="co-logout"
            disabled={isLoggingOut}
            onClick={() => {
              setIsLoggingOut(true);
              void logout();
            }}
          >
            {isLoggingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}
          </button>
        )}
      </div>
    </details>
  );
}

function TenantName({ tenant }: { tenant: Tenant }) {
  const { memberships = [], organization_name, property_name } = tenant;
  if (memberships.length > 1)
    return (
      <div className="co-acct-tenant">
        <small>Chi nhánh đang làm việc</small>
        <PropertySelect tenant={tenant} memberships={memberships} />
      </div>
    );
  if (!organization_name) return null;
  return (
    <div className="co-acct-tenant">
      <small className="co-tenant-name">
        {organization_name}
        {property_name && property_name !== organization_name && ` · ${property_name}`}
      </small>
    </div>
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
