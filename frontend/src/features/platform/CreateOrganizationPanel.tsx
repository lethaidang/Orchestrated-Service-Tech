import { useRef, useState, type FormEvent } from 'react';
import { api } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';
import { CopyButton } from '../../shared/ui/CopyButton';

interface CreateOrganizationPanelProps {
  notify: (message: string, isError?: boolean) => void;
  onCreated: () => Promise<unknown>;
}

export function CreateOrganizationPanel({ notify, onCreated }: CreateOrganizationPanelProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState('Không tạo tài khoản công khai.');
  const [inviteUrl, setInviteUrl] = useState('');
  const inviteInput = useRef<HTMLInputElement>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    setStatus('Đang tạo workspace…');
    setIsSubmitting(true);
    try {
      const result = await api<{ owner_invitation?: { invite_token?: string } }>(
        '/api/v1/platform/organizations',
        { method: 'POST', json: Object.fromEntries(new FormData(form)) },
      );
      setStatus('Workspace đã được tạo.');
      const token = result.owner_invitation?.invite_token;
      if (token) setInviteUrl(`${location.origin}/invite?token=${encodeURIComponent(token)}`);
      form.reset();
      await onCreated();
      notify('Đã tạo doanh nghiệp và chi nhánh đầu tiên.');
    } catch (error) {
      setStatus(errorMessage(error));
      notify(errorMessage(error), true);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section id="create" className="panel create-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">ONBOARDING</p>
          <h2>Tạo doanh nghiệp mới</h2>
          <p className="muted">Tạo workspace, chi nhánh đầu tiên và lời mời chủ sở hữu.</p>
        </div>
        <span className="tag">14 ngày dùng thử</span>
      </div>
      <form className="form-grid" onSubmit={submit}>
        <label>
          Tên doanh nghiệp
          <input name="name" required minLength={2} maxLength={120} placeholder="Ví dụ: Bếp Nhà Mình" />
        </label>
        <label>
          Mã định danh (slug)
          <input name="slug" required pattern="[a-z0-9][a-z0-9\-]{1,62}" placeholder="bep-nha-minh" />
        </label>
        <label className="span-2">
          Địa chỉ chi nhánh đầu tiên
          <input
            name="address"
            required
            minLength={5}
            maxLength={240}
            placeholder="Số nhà, đường, phường, quận, tỉnh/thành"
          />
        </label>
        <label className="span-2">
          Email chủ sở hữu
          <input name="owner_email" type="email" required placeholder="owner@example.com" />
        </label>
        <div className="span-2 form-actions">
          <button className="button" type="submit" disabled={isSubmitting}>
            Tạo workspace và lời mời
          </button>
          <span className="muted">{status}</span>
        </div>
      </form>
      <div className="invite-result" hidden={!inviteUrl}>
        <strong>Đã tạo lời mời chủ sở hữu</strong>
        <p>Chia sẻ đường dẫn một lần này cho người nhận. Không gửi token qua kênh công khai.</p>
        <div className="copy-row">
          <input ref={inviteInput} readOnly value={inviteUrl} aria-label="Liên kết lời mời" />
          <CopyButton key={inviteUrl} source={inviteInput} className="button secondary" label="Sao chép" />
        </div>
      </div>
    </section>
  );
}
