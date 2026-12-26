import { useState } from 'react';
import { api } from '../../shared/api/client';
import type { Notify } from '../../shared/ui/notice';
import { StatusPill } from '../../shared/ui/StatusPill';
import { LimitWarning } from './LimitWarning';
import { planQuotas } from './planLimits';
import { CHANNEL_LABELS, isWorkspaceAdmin, type Channel } from './types';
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
      <section className="card">
        <div className="card-head">
          <h2>Kênh đã kết nối</h2>
        </div>
        {workspace.channels.length ? (
          <ul className="channel-list">
            {workspace.channels.map((channel) => (
              <ChannelItem
                key={channel.id}
                channel={channel}
                canManage={canManage}
                notify={notify}
                reloadChannels={reloadChannels}
              />
            ))}
          </ul>
        ) : (
          <p className="empty">
            Chưa kết nối kênh nào. Tin nhắn từ Messenger, Instagram và Zalo sẽ về hộp thư sau khi kết nối.
          </p>
        )}
      </section>
      {canManage && <ChannelForm workspace={workspace} notify={notify} reloadChannels={reloadChannels} />}
    </>
  );
}

interface ChannelItemProps {
  channel: Channel;
  canManage: boolean;
  notify: Notify;
  reloadChannels: () => Promise<unknown>;
}

function ChannelItem({ channel, canManage, notify, reloadChannels }: ChannelItemProps) {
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
    <li className="channel">
      <div>
        <strong>{channel.display_name}</strong>
        <small>
          {CHANNEL_LABELS[channel.channel] ?? channel.channel} · ID {channel.external_account_id}
        </small>
      </div>
      <StatusPill label={isActive ? 'Đang bật' : 'Đã tắt'} tone={isActive ? 'ok' : 'warn'} />
      {canManage && (
        <div className="channel-actions">
          {channel.channel === 'zalo' && (
            <>
              <label className="field">
                Zalo App ID
                <input
                  inputMode="numeric"
                  maxLength={32}
                  value={appId}
                  onChange={(event) => setAppId(event.target.value)}
                />
              </label>
              <button
                type="button"
                className="button secondary"
                disabled={isBusy || !appId.trim() || appId.trim() === channel.app_id}
                onClick={() => update({ app_id: appId.trim() }, 'Đã cập nhật App ID của Zalo OA.')}
              >
                Lưu App ID
              </button>
            </>
          )}
          <button
            type="button"
            className="button secondary"
            disabled={isBusy}
            onClick={() =>
              update(
                { status: isActive ? 'disabled' : 'active' },
                `${isActive ? 'Đã tắt' : 'Đã bật'} ${channel.display_name}.`,
              )
            }
          >
            {isActive ? 'Tắt kết nối' : 'Bật kết nối'}
          </button>
        </div>
      )}
    </li>
  );
}

function ChannelForm({ workspace, notify, reloadChannels }: ChannelsPanelProps) {
  const [type, setType] = useState<Channel['channel']>('messenger');
  const isZalo = type === 'zalo';
  const { isBusy, onSubmit } = useSubmit(notify, async (form) => {
    await api('/api/v1/tenant/channels', { method: 'POST', json: Object.fromEntries(new FormData(form)) });
    form.reset();
    setType('messenger');
    await reloadChannels();
    notify('Đã lưu kết nối. Bước tiếp theo: khai báo webhook ở Meta hoặc Zalo để bắt đầu nhận tin.');
  });

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>Kết nối kênh mới</h2>
          <p className="muted">
            Lấy các mã bên dưới ở trang {isZalo ? 'Zalo for Developers' : 'Meta for Developers'}. Mã bí mật
            được mã hoá trước khi lưu.
          </p>
        </div>
      </div>
      <form className="stack" onSubmit={onSubmit}>
        <LimitWarning quota={planQuotas(workspace).channels} unit="kênh" />
        <div className="form-grid">
          <label className="field">
            Nền tảng
            <select
              name="channel"
              value={type}
              onChange={(event) => setType(event.target.value as Channel['channel'])}
            >
              {Object.entries(CHANNEL_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Tên hiển thị
            <input name="display_name" maxLength={160} placeholder="Ví dụ: Fanpage nhà hàng" required />
          </label>
          <label className="field">
            {isZalo ? 'ID Zalo OA' : 'ID trang'}
            <input name="external_account_id" maxLength={160} required />
          </label>
          {isZalo ? (
            <label key="app_id" className="field">
              Zalo App ID (chỉ gồm số)
              <input name="app_id" inputMode="numeric" pattern="[0-9]{1,32}" maxLength={32} required />
            </label>
          ) : (
            <label key="verify_token" className="field">
              Verify token
              <input name="verify_token" type="password" autoComplete="off" required />
            </label>
          )}
          <label className="field">
            Access token
            <input name="access_token" type="password" autoComplete="off" required />
          </label>
          <label className="field">
            App secret
            <input name="app_secret" type="password" autoComplete="off" required />
          </label>
        </div>
        <div className="form-actions">
          <button type="submit" className="button" disabled={isBusy}>
            Lưu kết nối
          </button>
        </div>
      </form>
    </section>
  );
}
