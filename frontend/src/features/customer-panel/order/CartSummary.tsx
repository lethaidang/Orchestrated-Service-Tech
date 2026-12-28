import { api } from '../../../shared/api/client';
import { formatMoney } from '../../../shared/lib/format';
import { Icon, type IconName } from '../../../shared/ui/Icon';
import { conversationPath } from '../../inbox/queries';
import type { Fulfillment, Order } from '../../inbox/types';
import { ActionButton } from '../ActionButton';
import { usePanel } from '../PanelContext';
import { addDays, shopDate } from '../booking/bookingTime';
import { EMPTY_ORDER_OPTIONS, wayOf, type CartItem, type OrderOptions } from '../usePanelDraft';
import { cartTotals, setNote } from './menu';

const MAX_QUANTITY = 99;
const WAYS: { id: Fulfillment; icon: IconName; label: string }[] = [
  { id: 'takeaway', icon: 'dish', label: 'Mang về' },
  { id: 'delivery', icon: 'truck', label: 'Giao tận nơi' },
  { id: 'dine_in', icon: 'table', label: 'Ăn tại quán' },
];
const WHEN_LABEL: Record<Fulfillment, string> = {
  takeaway: 'Giờ lấy',
  delivery: 'Giờ giao',
  dine_in: 'Giờ đến',
};

/** Phiếu gọi món: món + ghi chú từng món, cách nhận, giờ hẹn, ghi chú đơn; xong bấm lên đơn và tạo QR. */
export function CartSummary() {
  const { conversationId, draft, updateDraft, profile, setOrder } = usePanel();
  const { cart, delivery, orderOptions } = draft;
  const way = wayOf(draft);
  const { portions, subtotal } = cartTotals(cart);
  const today = shopDate(new Date());
  const tomorrow = addDays(today, 1);
  const setOptions = (changes: Partial<OrderOptions>) =>
    updateDraft({ orderOptions: { ...orderOptions, ...changes } });
  const setLine = (line: CartItem, qty: number) =>
    updateDraft({
      cart: qty
        ? cart.map((item) => (item === line ? { ...item, qty: Math.min(MAX_QUANTITY, qty) } : item))
        : cart.filter((item) => item !== line),
    });

  const createOrder = async () => {
    if (way === 'delivery' && !delivery) {
      updateDraft({ tab: 'ship' });
      throw new Error('Chưa chọn địa chỉ giao. Chọn ở tab Giao hàng rồi lên đơn.');
    }
    if (way === 'delivery' && delivery?.fee == null)
      throw new Error('Địa chỉ nằm ngoài vùng giao. Hỏi lại chủ quán trước khi lên đơn giao.');
    if (!profile.values.full_name.trim() || !profile.values.phone.trim()) {
      updateDraft({ tab: 'guest' });
      throw new Error('Cần họ tên và số điện thoại của khách để lên đơn. Điền ở tab Khách.');
    }
    await profile.save(); // máy chủ in tên khách lên bill
    const fulfillment =
      way === 'delivery' && delivery
        ? {
            fulfillment: 'delivery',
            address: delivery.address,
            delivery_fee: delivery.fee,
            delivery_km: delivery.km,
          }
        : { fulfillment: way };
    const note = orderOptions.note.trim();
    const order = await api<Order>(`${conversationPath(conversationId)}/orders`, {
      method: 'POST',
      json: {
        ...fulfillment,
        items: cart.map(({ menu_item_id, qty, note: itemNote }) => ({
          menu_item_id,
          qty,
          ...(itemNote?.trim() && { note: itemNote.trim() }),
        })),
        ...(orderOptions.time && { date: orderOptions.date || today, time: orderOptions.time }),
        ...(note && { notes: note }),
        guest_name: profile.values.full_name,
        guest_phone: profile.values.phone,
      },
    });
    updateDraft({ cart: [], orderOptions: EMPTY_ORDER_OPTIONS });
    setOrder(order);
  };

  return (
    <div className={`co-sheet${portions ? '' : ' empty'}`}>
      <div className="co-sheet-head">
        <Icon name="dish" />
        <strong>Phiếu gọi món</strong>
        {portions > 0 && <span className="co-sheet-count">{portions} phần</span>}
      </div>
      {portions ? (
        <ul className="co-sheet-lines">
          {cart.map((line) => (
            <li key={line.menu_item_id} className="co-sheet-line">
              <div className="co-sheet-top">
                <span className="co-sheet-name">{line.name}</span>
                <b>{formatMoney(line.price * line.qty)}</b>
              </div>
              <div className="co-sheet-ctl">
                <div className="co-sheet-qty">
                  <button
                    type="button"
                    className="co-btn"
                    aria-label={`Bớt ${line.name}`}
                    onClick={() => setLine(line, line.qty - 1)}
                  >
                    −
                  </button>
                  <b aria-label={`${line.qty} phần`}>{line.qty}</b>
                  <button
                    type="button"
                    className="co-btn"
                    aria-label={`Thêm ${line.name}`}
                    onClick={() => setLine(line, line.qty + 1)}
                  >
                    +
                  </button>
                </div>
                <input
                  className="co-input co-sheet-note"
                  maxLength={200}
                  placeholder="Ghi chú món: ít đá, không hành…"
                  aria-label={`Ghi chú cho ${line.name}`}
                  value={line.note ?? ''}
                  onChange={(event) =>
                    updateDraft({ cart: setNote(cart, line.menu_item_id, event.target.value) })
                  }
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="co-sheet-empty">
          Chưa có món. Bấm “✦ Tích hợp” để AI chọn theo chat, hoặc chọn ở thực đơn.
        </p>
      )}

      <div className="co-sheet-opts">
        <div className="co-way" role="group" aria-label="Cách nhận món">
          {WAYS.map(({ id, icon, label }) => (
            <button
              key={id}
              type="button"
              className={`co-way-btn${id === way ? ' on' : ''}`}
              aria-pressed={id === way}
              onClick={() => setOptions({ way: id })}
            >
              <Icon name={icon} />
              {label}
            </button>
          ))}
        </div>
        {way === 'delivery' && (
          <div className={`co-sheet-addr${delivery ? '' : ' missing'}`}>
            <Icon name="pin" />
            {delivery ? (
              <span>
                {delivery.address}
                <small>
                  {delivery.fee == null ? 'Ngoài vùng giao' : `Phí ship ${formatMoney(delivery.fee)}`}
                </small>
              </span>
            ) : (
              <span>
                Chưa chọn địa chỉ giao.{' '}
                <button type="button" className="co-link" onClick={() => updateDraft({ tab: 'ship' })}>
                  Chọn ở tab Giao hàng
                </button>
              </span>
            )}
          </div>
        )}
        <div className="co-sheet-when">
          <span className="co-sheet-label">{WHEN_LABEL[way]}</span>
          <button
            type="button"
            className={`co-choice${orderOptions.time ? '' : ' on'}`}
            aria-pressed={!orderOptions.time}
            onClick={() => setOptions({ time: '', date: '' })}
          >
            Làm ngay
          </button>
          <input
            className="co-input co-sheet-time"
            type="time"
            step={300}
            aria-label={WHEN_LABEL[way]}
            value={orderOptions.time}
            onChange={(event) => setOptions({ time: event.target.value })}
          />
          {orderOptions.time && (
            <select
              className="co-input co-sheet-day"
              aria-label="Ngày hẹn"
              value={orderOptions.date || today}
              onChange={(event) =>
                setOptions({ date: event.target.value === today ? '' : event.target.value })
              }
            >
              <option value={today}>Hôm nay</option>
              <option value={tomorrow}>Ngày mai</option>
              {orderOptions.date && ![today, tomorrow].includes(orderOptions.date) && (
                <option value={orderOptions.date}>{orderOptions.date.split('-').reverse().join('/')}</option>
              )}
            </select>
          )}
        </div>
        <label className="co-sheet-field">
          <span className="co-sheet-label">Ghi chú đơn</span>
          <input
            className="co-input"
            maxLength={300}
            placeholder="Dị ứng, muỗng đũa, dặn shipper…"
            value={orderOptions.note}
            onChange={(event) => setOptions({ note: event.target.value })}
          />
        </label>
      </div>

      <div className="co-sheet-sum">
        <span>Tiền món</span>
        <b>{formatMoney(subtotal)}</b>
      </div>
      {way === 'delivery' && delivery?.fee != null && (
        <div className="co-sheet-sum ship">
          <span>Phí ship (khách trả shipper)</span>
          <b>{formatMoney(delivery.fee)}</b>
        </div>
      )}
      <ActionButton
        className="primary co-make"
        title="Tạo đơn và bill QR thanh toán; nhân viên xem lại rồi tự bấm gửi khách."
        disabled={!portions}
        onAction={createOrder}
        successMessage="Đã lên đơn. Xem lại bill rồi bấm “Gửi khách”."
      >
        Lên đơn & tạo QR{portions > 0 && ` · ${formatMoney(subtotal)}`}
      </ActionButton>
    </div>
  );
}
