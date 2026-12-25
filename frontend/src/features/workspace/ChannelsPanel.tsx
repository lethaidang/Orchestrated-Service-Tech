import { useState } from 'react';
import { api } from '../../shared/api/client';
import type { Notify } from '../../shared/ui/notice';
import { isWorkspaceAdmin, type Channel } from './types';
import { useSubmit, useTask } from './useTask';
import type { Workspace } from './useWorkspace';

interface ChannelsPanelProps {
  workspace: Workspace;
  notify: Notify;
  reloadChannels: () => Promise<unknown>;
}

export function ChannelsPanel({ workspace, notify, reloadChannels }: ChannelsPanelProps) {
  const canManage = isWorkspaceAdmin(workspace.context.membership?.role);
  return (
    <>
      <div className="section-head">
        <div>
          <span className="eyebrow">OMNICHANNEL</span>
          <h2>Kết nối kênh chăm sóc khách</h2>
          <p>
            Thông tin xác thực được mã hóa AES-256-GCM trước khi lưu. Không nhập token demo hoặc token hết
            hạn.
          </p>
        </div>
      </div>
      <div className="channel-list">
        {!workspace.channels.length && <p className="field-help">Chưa kết nối kênh nào.</p>}
        {workspace.channels.map((channel) => (
          <ChannelCard
            key={channel.id}
            channel={channel}
            canManage={canManage}
            notify={notify}
            reloadChannels={reloadChannels}
          />
        ))}
      </div>
      {canManage && <ChannelForm notify={notify} reloadChannels={reloadChannels} />}
    </>
  );
}

interface ChannelCardProps {
  channel: Channel;
  canManage: boolean;
  notify: Notify;
  reloadChannels: () => Promise<unknown>;
}

function ChannelCard({ channel, canManage, notify, reloadChannels }: ChannelCardProps) {
  const [appId, setAppId] = useState(channel.app_id ?? '');
  const { isBusy, run } = useTask(notify);
  const isActive = channel.status === 'active';

  const update = (changes: { app_id?: string; status?: string }, message: string) =>
    run(async () => {
      await api(`/api/v1/tenant/channels/${encodeURIComponent(channel.id)}`, {
        method: 'PATCH',
        json: changes,
      });
      await reloadChannels();
      notify(message);
    });

  return (
    <article className="channel-card">
      <strong>
        {channel.display_name} · {channel.channel}
      </strong>
      <small>
        {channel.external_account_id} · {channel.status}
      </small>
      {canManage && channel.channel === 'zalo' && (
        <>
          <label>
            Zalo App ID
            <input
              inputMode="numeric"
              maxLength={32}
              placeholder="Nhập App ID để xác minh webhook"
              value={appId}
              onChange={(event) => setAppId(event.target.value)}
            />
          </label>
          <button
            type="button"
            className="button button-ghost"
            disabled={isBusy}
            onClick={() => update({ app_id: appId.trim() }, 'Đã cập nhật App ID của Zalo OA.')}
          >
            Lưu App ID
          </button>
        </>
      )}
      {canManage && (
        <button
          type="button"
          className="button button-ghost"
          disabled={isBusy}
          onClick={() => update({ status: isActive ? 'disabled' : 'active' }, 'Đã cập nhật trạng thái kênh.')}
        >
          {isActive ? 'Tắt kết nối' : 'Kích hoạt'}
        </button>
      )}
    </article>
  );
}

function ChannelForm({ notify, reloadChannels }: Omit<ChannelsPanelProps, 'workspace'>) {
  const { isBusy, onSubmit } = useSubmit(notify, async (form) => {
    // Ô không bắt buộc mà để trống thì không gửi: hợp đồng API chỉ nhận app_id dạng số.
    const filledFields = [...new FormData(form)].filter(([, value]) => value !== '');
    await api('/api/v1/tenant/channels', { method: 'POST', json: Object.fromEntries(filledFields) });
    form.reset();
    await reloadChannels();
    notify('Đã lưu thông tin kết nối. Hãy cấu hình webhook callback ở Meta/Zalo để nhận sự kiện.');
  });

  return (
    <form className="form-card" onSubmit={onSubmit}>
      <div className="form-title">
        <strong>Thêm tài khoản kênh</strong>
        <span>Website Widget dùng API key riêng ở mục Cửa hàng</span>
      </div>
      <div className="form-row">
        <label>
          Nền tảng
          <select name="channel">
            <option value="messenger">Facebook Messenger</option>
            <option value="instagram">Instagram</option>
            <option value="zalo">Zalo OA</option>
          </select>
        </label>
        <label>
          ID Page / OA
          <input name="external_account_id" maxLength={160} required />
        </label>
      </div>
      <label>
        Tên hiển thị
        <input name="display_name" maxLength={160} placeholder="Fanpage Nhà hàng" required />
      </label>
      <label>
        Access token
        <input name="access_token" type="password" autoComplete="off" required />
      </label>
      <div className="form-row">
        <label>
          App secret
          <input name="app_secret" type="password" autoComplete="off" required />
        </label>
        <label>
          Verify token
          <input name="verify_token" type="password" autoComplete="off" />
        </label>
        <label>
          Zalo App ID
          <input name="app_id" inputMode="numeric" pattern="[0-9]{1,32}" maxLength={32} />
        </label>
      </div>
      <p className="field-help">
        Messenger/Instagram cần Verify token để xác nhận webhook. Zalo OA cần App ID và xác minh chữ ký bằng
        App secret; khi đổi sang Zalo phải nhập App ID. Cấu hình callback URL theo tài liệu tích hợp kênh.
      </p>
      <button type="submit" className="button button-primary" disabled={isBusy}>
        Lưu kết nối
      </button>
    </form>
  );
}
