import { useState, type FormEvent } from 'react';
import { api } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';

const MIN_TOKEN_LENGTH = 40;

export function InviteForm({ token }: { token: string }) {
  const isValidLink = token.length >= MIN_TOKEN_LENGTH;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(
    isValidLink ? '' : 'Liên kết lời mời không hợp lệ hoặc đã bị thiếu token.',
  );
  const [success, setSuccess] = useState('');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    setIsSubmitting(true);
    try {
      const result = await api<{ existing_account?: boolean }>('/api/v1/invitations/accept', {
        method: 'POST',
        json: { ...fields, token },
        anonymous: true,
      });
      setSuccess(
        result.existing_account
          ? 'Đã tham gia workspace. Hãy đăng nhập bằng tài khoản hiện tại của bạn.'
          : 'Đã tham gia workspace. Bạn có thể đăng nhập bằng tên đăng nhập và mật khẩu vừa tạo.',
      );
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="invite-shell">
      <a href="/" className="brand">
        <span>C</span> ChatOS
      </a>
      <section className="invite-card">
        <p className="eyebrow">WORKSPACE INVITATION</p>
        <h1>Tham gia doanh nghiệp</h1>
        <p className="sub">
          Lời mời chỉ dùng một lần. Tài khoản mới tạo username/mật khẩu; tài khoản đã có cần nhập đúng
          username và mật khẩu hiện tại để xác nhận tham gia.
        </p>
        <form id="invite-form" hidden={!isValidLink || Boolean(success)} onSubmit={submit}>
          <label>
            Tên đăng nhập
            <input
              name="username"
              autoComplete="username"
              minLength={3}
              maxLength={80}
              pattern="[a-zA-Z0-9][a-zA-Z0-9._\-]{2,79}"
              required
              placeholder="ten.dang.nhap"
            />
          </label>
          <label>
            Tên hiển thị
            <input name="display_name" autoComplete="name" maxLength={120} placeholder="Tên của bạn" />
          </label>
          <label>
            Mật khẩu
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              minLength={10}
              maxLength={1024}
              required
              placeholder="Tối thiểu 10 ký tự"
            />
          </label>
          <button type="submit" id="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Đang xác nhận…' : 'Chấp nhận lời mời'}
          </button>
        </form>
        <p id="message" role="status" className={success ? 'success' : ''}>
          {success || error}
        </p>
        <a className="back" href="/">
          Quay lại đăng nhập
        </a>
      </section>
      <footer>ChatOS · F&amp;B operations platform</footer>
    </main>
  );
}
