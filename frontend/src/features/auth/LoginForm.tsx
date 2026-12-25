import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '../../shared/api/client';
import { setToken } from '../../shared/api/session';
import { errorMessage } from '../../shared/lib/errors';
import { matches } from '../../shared/lib/media';
import { LoginIcon } from './LoginIcon';

interface LoginResponse {
  token: string;
  tenant?: { is_platform_admin?: boolean; property_id?: string | null };
}

export function LoginForm({ onSignedIn }: { onSignedIn: () => void }) {
  const username = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    // Tránh tự bật bàn phím ảo khi mở trang trên điện thoại / máy tính bảng.
    if (matches('(pointer: fine) and (min-width: 781px)')) username.current?.focus();
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const usernameInput = username.current!;
    const passwordInput = password.current!;
    const name = usernameInput.value.trim().toLowerCase();
    setError('');
    if (!name || !passwordInput.value) {
      setError('Vui lòng nhập tên đăng nhập và mật khẩu.');
      (name ? passwordInput : usernameInput).focus();
      return;
    }
    setIsSubmitting(true);
    try {
      const { token, tenant } = await api<LoginResponse>('/api/v1/auth/login', {
        method: 'POST',
        json: { username: name, password: passwordInput.value },
        anonymous: true,
      });
      setToken(token);
      // Quản trị nền tảng không thuộc chi nhánh nào nên không có hộp thư để mở.
      if (tenant?.is_platform_admin && !tenant.property_id) location.href = '/platform';
      else onSignedIn();
    } catch (failure) {
      // fetch chỉ ném TypeError khi không tới được máy chủ.
      setError(
        failure instanceof TypeError
          ? 'Không kết nối được máy chủ. Vui lòng thử lại sau ít phút.'
          : errorMessage(failure),
      );
      passwordInput.select();
    } finally {
      setIsSubmitting(false);
    }
  };

  const togglePassword = () => {
    setIsPasswordVisible((isVisible) => !isVisible);
    password.current?.focus();
  };

  return (
    <form className="co-login" noValidate aria-labelledby="co-login-title" onSubmit={submit}>
      <div className="co-login-cardhead">
        <span className="co-login-lockmark" aria-hidden="true">
          <LoginIcon name="lock" />
        </span>
        <div className="co-login-cardtitle">
          <h1 id="co-login-title">Chào mừng trở lại</h1>
          <p>Đăng nhập để tiếp tục công việc của bạn.</p>
        </div>
      </div>
      <div className="co-login-field">
        <label className="co-login-label" htmlFor="co-login-username">
          Tên đăng nhập
        </label>
        <span className="co-login-field-icon" aria-hidden="true">
          <LoginIcon name="user" />
        </span>
        <input
          ref={username}
          id="co-login-username"
          className="co-login-input"
          name="username"
          type="text"
          placeholder="Nhập tên đăng nhập"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={80}
          required
        />
      </div>
      <div className="co-login-field co-login-field-password">
        <label className="co-login-label" htmlFor="co-login-password">
          Mật khẩu
        </label>
        <span className="co-login-field-icon" aria-hidden="true">
          <LoginIcon name="lock" />
        </span>
        <input
          ref={password}
          id="co-login-password"
          className="co-login-input"
          name="password"
          type={isPasswordVisible ? 'text' : 'password'}
          placeholder="Nhập mật khẩu"
          autoComplete="current-password"
          maxLength={1024}
          required
        />
        <button
          type="button"
          className="co-login-password-toggle"
          aria-label={isPasswordVisible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          aria-pressed={isPasswordVisible}
          onClick={togglePassword}
        >
          <LoginIcon name={isPasswordVisible ? 'hide' : 'show'} />
        </button>
      </div>
      <p className="co-login-err" role="alert" aria-live="polite" hidden={!error}>
        {error}
      </p>
      <button
        type="submit"
        className={`co-login-submit${isSubmitting ? ' loading' : ''}`}
        disabled={isSubmitting}
      >
        <span className="co-login-submit-label">{isSubmitting ? 'Đang xác thực…' : 'Đăng nhập'}</span>
        <span className="co-login-submit-icon" aria-hidden="true">
          <LoginIcon name="arrow" />
        </span>
      </button>
      <p className="co-login-help">
        Tài khoản được cấp bởi quản trị viên. Không có chức năng đăng ký tài khoản mới.
      </p>
    </form>
  );
}
