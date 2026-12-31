// Ba thẻ trong Cài đặt quán: bộ màu của quán, luật riêng cho AI, và shipper quen của quán.
import { useState } from 'react';
import { api } from '../../shared/api/client';
import type { Notify } from '../../shared/ui/notice';
import type { AiRules, Settings, Shipper, ShopTheme } from './types';
import { useSubmit } from './useTask';

const THEMES: { id: ShopTheme; name: string; note: string; night: string; brand: string; tint: string }[] = [
  {
    id: 'logo',
    name: 'Màu logo',
    note: 'Xanh than, xanh bong bóng',
    night: '#102868',
    brand: '#2454b4',
    tint: '#e9f0fb',
  },
  {
    id: 'cam',
    name: 'Cam bếp lửa',
    note: 'Ấm, hợp quán nướng, lẩu',
    night: '#431407',
    brand: '#c2410c',
    tint: '#fff1e6',
  },
  {
    id: 'la',
    name: 'Lá chuối',
    note: 'Tươi, hợp quán chay, cơm nhà',
    night: '#14361a',
    brand: '#2f7d2a',
    tint: '#eaf6e8',
  },
  {
    id: 'ngoc',
    name: 'Ngọc bích',
    note: 'Mát, hợp quán trà, cà phê',
    night: '#083b38',
    brand: '#0f766e',
    tint: '#e3f4f2',
  },
];

export function ThemeCard({
  settings,
  notify,
  onSaved,
}: {
  settings: Settings;
  notify: Notify;
  onSaved: (settings: Settings) => void;
}) {
  const [theme, setTheme] = useState<ShopTheme>(settings.theme ?? 'logo');
  const { isBusy, onSubmit } = useSubmit(notify, async () => {
    await api('/api/v1/tenant/appearance', { method: 'PUT', json: { theme } });
    onSaved({ ...settings, theme });
    notify('Đã đổi màu quán. Hộp thư và khung chat trên website sẽ đổi theo khi tải lại.');
  });

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>Màu quán</h2>
          <p className="muted">Áp dụng cho hộp thư của nhân viên và khung chat khách thấy trên website.</p>
        </div>
      </div>
      <form className="stack" onSubmit={onSubmit}>
        <fieldset className="theme-picks">
          <legend className="sr-only">Chọn bộ màu</legend>
          {THEMES.map((option) => (
            <label key={option.id} className="theme-pick">
              <input
                type="radio"
                name="theme"
                value={option.id}
                checked={theme === option.id}
                onChange={() => setTheme(option.id)}
              />
              <span className="theme-swatch" aria-hidden="true">
                <span style={{ background: option.night }} />
                <span style={{ background: option.brand }} />
                <span style={{ background: option.tint }} />
              </span>
              <span className="theme-name">{option.name}</span>
              <span className="theme-note">{option.note}</span>
            </label>
          ))}
        </fieldset>
        <div className="form-actions">
          <button type="submit" className="button" disabled={isBusy || theme === (settings.theme ?? 'logo')}>
            Lưu màu quán
          </button>
        </div>
      </form>
    </section>
  );
}

const ACTIONS: { key: 'take_orders' | 'book_tables' | 'quote_delivery'; label: string; off: string }[] = [
  {
    key: 'take_orders',
    label: 'Tự lên đơn khi khách chốt món',
    off: 'Tắt thì AI ghi món khách chọn và nhờ nhân viên lên đơn.',
  },
  {
    key: 'book_tables',
    label: 'Tự giữ bàn khi khách đặt',
    off: 'Tắt thì AI hỏi giờ, số người rồi nhờ nhân viên giữ bàn.',
  },
  { key: 'quote_delivery', label: 'Báo phí giao hàng', off: 'Tắt thì AI nói nhân viên sẽ báo phí ship.' },
];

export function AiRulesCard({
  settings,
  notify,
  onSaved,
}: {
  settings: Settings;
  notify: Notify;
  onSaved: (settings: Settings) => void;
}) {
  const rules = settings.ai_rules;
  const { isBusy, onSubmit } = useSubmit(notify, async (form) => {
    const data = new FormData(form);
    const next: AiRules = {
      manual_integrate: data.has('manual_integrate'),
      take_orders: data.has('take_orders'),
      book_tables: data.has('book_tables'),
      quote_delivery: data.has('quote_delivery'),
      tone: data.get('tone') === 'lich_su' ? 'lich_su' : 'than_mat',
      greeting: String(data.get('greeting') ?? ''),
      extra_rules: String(data.get('extra_rules') ?? ''),
    };
    const saved = await api<AiRules>('/api/v1/tenant/ai-rules', { method: 'PUT', json: next });
    onSaved({ ...settings, ai_rules: saved });
    notify('Đã lưu luật cho AI. Tin nhắn tiếp theo của khách sẽ theo luật mới.');
  });

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>Luật cho AI</h2>
          <p className="muted">
            AI trả lời khách theo các luật này. Luật gốc vẫn luôn giữ: không giảm giá, không bịa thông tin.
          </p>
        </div>
      </div>
      <form className="stack" onSubmit={onSubmit}>
        <fieldset className="rule-list">
          <legend>Tích hợp ChatOS</legend>
          <label className="rule-row">
            <input type="checkbox" name="manual_integrate" defaultChecked={rules?.manual_integrate ?? true} />
            <span>
              <strong>Nhân viên tự bấm “✦ Tích hợp”</strong>
              <small>
                Bật: AI đọc chat và điền sẵn các ô, nhân viên lên đơn, gửi QR, giữ bàn và thu tiền.
              </small>
              <small>
                Tắt: AI tự làm hết. Khách chốt thì AI lên đơn, tính phí ship, gửi bill QR, giữ bàn; khách báo
                đã chuyển khoản thì AI tự bấm “Đã thu tiền”. AI không xem được tài khoản ngân hàng, nên quán
                vẫn cần đối chiếu tiền về.
              </small>
            </span>
          </label>
        </fieldset>
        <fieldset className="rule-list">
          <legend>AI được làm</legend>
          {ACTIONS.map((action) => (
            <label key={action.key} className="rule-row">
              <input type="checkbox" name={action.key} defaultChecked={rules?.[action.key] ?? true} />
              <span>
                <strong>{action.label}</strong>
                <small>{action.off}</small>
              </span>
            </label>
          ))}
        </fieldset>
        <fieldset className="rule-tone">
          <legend>Giọng trả lời</legend>
          <label>
            <input type="radio" name="tone" value="than_mat" defaultChecked={rules?.tone !== 'lich_su'} />
            Thân mật, như nhân viên quán quen
          </label>
          <label>
            <input type="radio" name="tone" value="lich_su" defaultChecked={rules?.tone === 'lich_su'} />
            Lịch sự, trang trọng
          </label>
        </fieldset>
        <label className="field">
          Câu chào khách mới (để trống thì AI tự chào)
          <input
            name="greeting"
            maxLength={300}
            placeholder="Ví dụ: Dạ quán Your Hearths xin chào, mình muốn dùng món gì ạ?"
            defaultValue={rules?.greeting ?? ''}
          />
        </label>
        <label className="field">
          Luật thêm của quán
          <textarea
            name="extra_rules"
            rows={4}
            maxLength={1500}
            placeholder={
              'Mỗi dòng một luật, ví dụ:\nKhông nhận đơn sau 21h30.\nMón cay thì hỏi khách ăn cay mức nào.'
            }
            defaultValue={rules?.extra_rules ?? ''}
          />
        </label>
        <div className="form-actions">
          <button type="submit" className="button" disabled={isBusy}>
            Lưu luật cho AI
          </button>
        </div>
      </form>
    </section>
  );
}

/** Shipper quen: đơn giao hàng vừa thu tiền thì hệ thống tự chọn người đang ít đơn nhất và báo khách. */
export function ShippersCard({
  settings,
  notify,
  onSaved,
}: {
  settings: Settings;
  notify: Notify;
  onSaved: (settings: Settings) => void;
}) {
  const [rows, setRows] = useState<Shipper[]>(() =>
    settings.shippers?.length ? settings.shippers : [{ name: '', phone: '' }],
  );
  const change = (index: number, patch: Partial<Shipper>) =>
    setRows((list) => list.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  const { isBusy, onSubmit } = useSubmit(notify, async () => {
    const filled = rows.filter((row) => row.name.trim() || row.phone.trim());
    const saved = await api<{ shippers: Shipper[] }>('/api/v1/tenant/shippers', {
      method: 'PUT',
      json: { shippers: filled },
    });
    onSaved({ ...settings, shippers: saved.shippers });
    const dropped = filled.length - saved.shippers.length;
    notify(
      dropped > 0
        ? `Đã lưu ${saved.shippers.length} shipper. Bỏ ${dropped} dòng thiếu tên, sai số hoặc trùng số.`
        : `Đã lưu ${saved.shippers.length} shipper.`,
      dropped > 0,
    );
  });

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>Shipper của quán</h2>
          <p className="muted">
            Đơn giao hàng vừa bấm "Đã thu tiền" sẽ tự gắn shipper đang ít đơn nhất, và khách nhận được tên, số
            của shipper. Để trống thì lễ tân tự chọn như cũ.
          </p>
        </div>
      </div>
      <form className="stack" onSubmit={onSubmit}>
        <ul className="shipper-list">
          {rows.map((row, index) => (
            <li key={index} className="shipper-row">
              <label className="field">
                Tên shipper
                <input
                  value={row.name}
                  maxLength={60}
                  placeholder="Ví dụ: Anh Tùng"
                  onChange={(event) => change(index, { name: event.target.value })}
                />
              </label>
              <label className="field">
                Số điện thoại
                <input
                  value={row.phone}
                  inputMode="tel"
                  maxLength={16}
                  placeholder="0912345678"
                  onChange={(event) => change(index, { phone: event.target.value })}
                />
              </label>
              <button
                type="button"
                className="button secondary"
                aria-label={`Xoá shipper ${row.name || index + 1}`}
                onClick={() => setRows((list) => list.filter((_, i) => i !== index))}
              >
                Xoá
              </button>
            </li>
          ))}
        </ul>
        <div className="form-actions">
          <button
            type="button"
            className="button secondary"
            disabled={rows.length >= 20}
            onClick={() => setRows((list) => [...list, { name: '', phone: '' }])}
          >
            + Thêm shipper
          </button>
          <button type="submit" className="button" disabled={isBusy}>
            Lưu danh sách shipper
          </button>
        </div>
      </form>
    </section>
  );
}
