import { LoginForm } from './LoginForm';

const CHANNELS = [
  ['Messenger', 'M', 'messenger'],
  ['Instagram', '◎', 'instagram'],
  ['Zalo', 'Z', 'zalo'],
  ['Website', 'W', 'web'],
];

export function LoginScreen({ onSignedIn }: { onSignedIn: () => void }) {
  return (
    <div className="co-login-wrap">
      <div className="co-login-shell">
        <section className="co-login-brand">
          <div className="co-login-brand-top">
            <img
              className="co-login-logo"
              src="/brand/chatos-your-hearths.png"
              alt="ChatOS by Yours Hearth"
              width={568}
              height={224}
            />
            <span className="co-login-secure">
              <span /> Không gian nội bộ
            </span>
          </div>
          <div className="co-login-story">
            <p className="co-login-eyebrow">Một không gian · Mọi cuộc trò chuyện</p>
            <h2>Mọi cuộc trò chuyện. Một không gian làm việc.</h2>
            <p className="co-login-description">
              Theo dõi và phản hồi khách hàng từ các kênh quen thuộc trong một hộp thư thống nhất.
            </p>
          </div>
          <div className="co-login-brand-foot">
            <div className="co-login-channels">
              {CHANNELS.map(([label, mark, className]) => (
                <span key={label} className={`co-login-channel ${className}`}>
                  <i>{mark}</i>
                  {label}
                </span>
              ))}
            </div>
            <span className="co-login-availability">
              <i />
              Không gian làm việc dành cho nhân viên
            </span>
          </div>
        </section>
        <section className="co-login-panel">
          <LoginForm onSignedIn={onSignedIn} />
          <p className="co-login-copyright">© {new Date().getFullYear()} ChatOS · Yours Hearth</p>
        </section>
      </div>
    </div>
  );
}
