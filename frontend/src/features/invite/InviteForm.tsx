import { useState, type FormEvent } from 'react';
import { api } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';

const MIN_TOKEN_LENGTH = 40;

export function InviteForm({ token }: { token: string }) {
  const isValidLink = token.length >= MIN_TOKEN_LENGTH;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(
    isValidLink ? '' : 'Liên kết lời mời không hợp lệ. Hãy xin người mời gửi lại liên kết đầy đủ.',
  );
  const [success, setSuccess] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const isFormVisible = isValidLink && !success;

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
      <a href="/" aria-label="ChatOS, về trang đăng nhập">
        <img className="logo" src="/brand/chatos-your-hearths.png" alt="" />
      </a>
      <section className="invite-card">
        <div>
          <h1>{success ? 'Bạn đã sẵn sàng' : 'Tham gia doanh nghiệp'}</h1>
          {isFormVisible && (
            <p className="muted">
              Chưa có tài khoản ChatOS? Hãy đặt tên đăng nhập và mật khẩu mới. Đã có tài khoản thì nhập đúng
              tên đăng nhập và mật khẩu đang dùng.
            </p>
          )}
        </div>
        <p role="status" className={`notice${success ? '' : ' error'}`} hidden={!success && !error}>
          {success || error}
        </p>
        {isFormVisible && (
          <form onSubmit={submit}>
            <label className="field">
              Tên đăng nhập
              <input
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                minLength={3}
                maxLength={80}
                pattern="[a-zA-Z0-9][a-zA-Z0-9._\-]{2,79}"
                title="Chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang"
                required
                placeholder="ten.dang.nhap"
              />
            </label>
            <label className="field">
              Tên hiển thị (không bắt buộc)
              <input name="display_name" autoComplete="name" maxLength={120} placeholder="Tên của bạn" />
            </label>
            <label className="field">
              Mật khẩu
              <input
                name="password"
                type={isPasswordVisible ? 'text' : 'password'}
                autoComplete="current-password"
                minLength={10}
                maxLength={1024}
                required
                placeholder="Tối thiểu 10 ký tự"
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={isPasswordVisible}
                onChange={(event) => setIsPasswordVisible(event.target.checked)}
              />
              Hiện ký tự đã nhập
            </label>
            <button type="submit" className="button" disabled={isSubmitting}>
              {isSubmitting ? 'Đang xác nhận…' : 'Chấp nhận lời mời'}
            </button>
          </form>
        )}
        {success ? (
          <a className="button" href="/">
            Đến trang đăng nhập
          </a>
        ) : (
          <a className="back" href="/">
            Quay lại đăng nhập
          </a>
        )}
      </section>
    </main>
  );
}
