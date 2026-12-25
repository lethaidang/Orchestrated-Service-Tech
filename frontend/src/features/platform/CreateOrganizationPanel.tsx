import { useRef, useState, type FormEvent } from 'react';
import { api } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';
import { CopyButton } from '../../shared/ui/CopyButton';
import type { Notify } from '../../shared/ui/notice';

interface CreateOrganizationPanelProps {
  notify: Notify;
  onCreated: () => Promise<unknown>;
}

export function CreateOrganizationPanel({ notify, onCreated }: CreateOrganizationPanelProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [inviteUrl, setInviteUrl] = useState('');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    setIsSubmitting(true);
    try {
      const result = await api<{ owner_invitation?: { invite_token?: string } }>(
        '/api/v1/platform/organizations',
        { method: 'POST', json: Object.fromEntries(new FormData(form)) },
      );
      const token = result.owner_invitation?.invite_token;
      if (token) setInviteUrl(`${location.origin}/invite?token=${encodeURIComponent(token)}`);
      form.reset();
      await onCreated();
      notify('Đã tạo doanh nghiệp. Hãy sao chép lời mời và gửi riêng cho chủ sở hữu.');
    } catch (error) {
      notify(errorMessage(error), true);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section id="create" className="card">
      <div className="card-head">
        <div>
          <h2>Tạo doanh nghiệp</h2>
          <p className="muted">Gồm chi nhánh đầu tiên và lời mời cho chủ sở hữu. Dùng thử 14 ngày.</p>
        </div>
      </div>
      <form className="form-grid" onSubmit={submit}>
        <label className="field">
          Tên doanh nghiệp
          <input name="name" required minLength={2} maxLength={120} placeholder="Ví dụ: Bếp Nhà Mình" />
        </label>
        <label className="field">
          Mã định danh (chữ thường không dấu, số, gạch ngang)
          <input name="slug" required pattern="[a-z0-9][a-z0-9\-]{1,62}" placeholder="bep-nha-minh" />
        </label>
        <label className="field">
          Địa chỉ chi nhánh đầu tiên
          <input
            name="address"
            required
            minLength={5}
            maxLength={240}
            placeholder="Số nhà, đường, phường, quận, tỉnh/thành"
          />
        </label>
        <label className="field">
          Email chủ sở hữu
          <input name="owner_email" type="email" required placeholder="chuquan@nhahang.vn" />
        </label>
        <div className="wide form-actions">
          <button className="button" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Đang tạo…' : 'Tạo doanh nghiệp'}
          </button>
        </div>
      </form>
      {inviteUrl && <OwnerInviteLink key={inviteUrl} url={inviteUrl} />}
    </section>
  );
}

function OwnerInviteLink({ url }: { url: string }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="copy-result">
      <div className="copy-row">
        <label className="field">
          Lời mời chủ sở hữu
          <input ref={input} readOnly value={url} />
        </label>
        <CopyButton source={input} className="button" label="Sao chép" />
      </div>
      <p className="help">Liên kết chỉ hiện một lần và chỉ dùng được một lần. Đừng đăng ở nơi công khai.</p>
    </div>
  );
}
