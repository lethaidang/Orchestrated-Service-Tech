import { usePanel } from '../PanelContext';
import type { GuestProfileState } from '../useGuestProfile';
import { MenuPicker } from './MenuPicker';
import { OrderProgress } from './OrderProgress';

export function OrderTab() {
  const { order } = usePanel();
  return <div className="co-fnb">{order ? <OrderProgress order={order} /> : <MenuPicker />}</div>;
}

/** Ghi chú về khách (dị ứng, kiêng, khách quen…) ở tab Khách; tab Món hiện bản gọn để nhân viên thấy trước khi lên món. */
export function NotesField({ profile: { values, edit } }: { profile: GuestProfileState }) {
  return (
    <label className="co-field co-notes-field">
      <span className="co-label">
        Ghi chú & lưu ý<span className="co-sec-tag">Chỉ nhân viên thấy</span>
      </span>
      <textarea
        className="co-input co-notes"
        name="notes"
        rows={2}
        maxLength={2000}
        placeholder="Vd. Ít cay · không hành · dị ứng đậu phộng · khách quen…"
        aria-label="Ghi chú và lưu ý về khách"
        value={values.notes}
        onChange={(event) => edit('notes', event.target.value)}
      />
    </label>
  );
}
