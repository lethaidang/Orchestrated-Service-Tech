import { useQuery } from '@tanstack/react-query';
import { api } from '../../../shared/api/client';
import { formatMoney } from '../../../shared/lib/format';
import { Icon, type IconName } from '../../../shared/ui/Icon';
import { conversationPath } from '../../inbox/queries';
import type { Fulfillment, Order } from '../../inbox/types';
import { ActionButton } from '../ActionButton';
import { usePanel } from '../PanelContext';
import { addDays, shopDate } from '../booking/bookingTime';
import { EMPTY_ORDER_OPTIONS, wayOf, type CartItem, type OrderOptions } from '../usePanelDraft';
import { quoteFor } from '../delivery/deliveryAddress';
import { locateAddress } from '../delivery/mapApi';
import { cartTotals, menuQuery, setNote, type MenuItem } from './menu';

const shopQuery = {
  queryKey: ['shop'],
  queryFn: () => api<{ delivery_fee?: number | string }>('/api/v1/inbox/shop'),
};
const MAX_QUANTITY = 99;
const WAYS: { id: Fulfillment; icon: IconName; label: string }[] = [
  { id: 'takeaway', icon: 'dish', label: 'Mang về' },
  { id: 'delivery', icon: 'truck', label: 'Giao tận nơi' },
  { id: 'dine_in', icon: 'table', label: 'Ăn tại quán' },
];
const WHEN_LABEL: Record<Fulfillment, string> = {
  takeaway: 'Giờ lấy',
  delivery: 'Giờ giao',
  dine_in: 'Giờ dọn',
};
// Ghi chú hay gặp: bấm để thêm / bỏ, khỏi gõ. Chip cùng nhóm loại nhau (chọn "Rất ngọt" thì bỏ "Ít đường").
const DRINK_NOTES = [
  ['Không đường', 'Ít đường', 'Vừa ngọt', 'Rất ngọt'],
  ['Không đá', 'Ít đá', 'Nhiều đá', 'Nóng'],
];
const FOOD_NOTES = [['Không cay', 'Ít cay', 'Cay nhiều'], ['Không hành'], ['Không rau'], ['Nước để riêng']];
const CANNOT_EAT = ['Đậu phộng', 'Hải sản', 'Sữa', 'Trứng', 'Ăn chay'];
const DRINK_WORDS = /uống|uong|nước|nuoc|cà phê|ca phe|trà|tra |sinh tố|sinh to|drink|coffee|tea/i;
// Nhóm món quyết định trước ("Món nước" như phở, bún là món ăn); nhóm không rõ thì xem tên món.
const isDrink = (item: MenuItem | undefined) => {
  if (!item) return false;
  const category = item.category?.trim() ?? '';
  if (/^món/i.test(category)) return false;
  return DRINK_WORDS.test(category) || DRINK_WORDS.test(item.name);
};
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const noteParts = (note: string | undefined) =>
  (note ?? '')
    .split(/\s*,\s*/)
    .map((part) => part.trim())
    .filter(Boolean);

function toggleNote(note: string | undefined, chip: string, group: string[]) {
  const parts = noteParts(note);
  const has = parts.some((part) => plain(part) === plain(chip));
  if (has) return parts.filter((part) => plain(part) !== plain(chip)).join(', ');
  const others = group.map(plain);
  return [...parts.filter((part) => !others.includes(plain(part))), chip].join(', ');
}
// Dị ứng: "Dị ứng đậu phộng" (AI điền) cũng tính là đã chọn "Đậu phộng"; bỏ chọn thì bỏ cả vế đó.
const mentions = (text: string, chip: string) => plain(text).includes(plain(chip));
function toggleCannotEat(text: string, chip: string) {
  const parts = noteParts(text);
  const has = parts.some((part) => mentions(part, chip));
  return (has ? parts.filter((part) => !mentions(part, chip)) : [...parts, chip]).join(', ');
}

/** Món đã chọn kèm ghi chú (từng món, dị ứng / không ăn được, dặn thêm), rồi cách nhận, giờ; xong bấm tạo QR thanh toán. */
export function CartSummary() {
  const { conversationId, draft, updateDraft, profile, setOrder } = usePanel();
  const { data: menu = [] } = useQuery(menuQuery);
  const { data: shop } = useQuery(shopQuery);
  const { cart, orderOptions } = draft;
  const way = wayOf(draft);
  const { portions, subtotal } = cartTotals(cart);
  // Phí ship cộng vào bill: theo vị trí địa chỉ khách; chưa có vị trí thì tạm tính theo phí mặc định của quán.
  const address = profile.values.address.trim();
  const quote = way === 'delivery' ? quoteFor(address, draft) : null;
  const shipFee = way !== 'delivery' ? 0 : quote ? (quote.fee ?? 0) : Number(shop?.delivery_fee ?? 0);
  const total = subtotal + shipFee;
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
  const hasFood = cart.some((line) => !isDrink(menu.find((item) => item.id === line.menu_item_id)));
  const missing = [
    !profile.values.full_name.trim() && 'họ tên',
    !profile.values.phone.trim() && 'SĐT',
  ].filter(Boolean);

  // Lên món không cần địa chỉ: khách thanh toán xong, panel mới chuyển địa chỉ sang tab Giao hàng.
  // Đơn giao chỉ lấy km, phí ship của địa chỉ đó để cộng vào bill; bản đồ lỗi / không khớp thì bill ghi rõ là tạm tính.
  const findQuote = async () => {
    if (way !== 'delivery' || quote || !address || draft.located === address) return quote;
    const found = await locateAddress(address).catch(() => null);
    if (found) updateDraft({ located: address, delivery: found });
    return found;
  };
  const createOrder = async () => {
    if (!profile.values.full_name.trim() || !profile.values.phone.trim()) {
      updateDraft({ tab: 'guest' });
      throw new Error('Cần họ tên và số điện thoại của khách để lên đơn. Điền ở tab Khách.');
    }
    await profile.save(); // máy chủ in tên khách lên bill
    const table = way === 'dine_in' ? orderOptions.table.trim() : '';
    const allergy = orderOptions.allergy.trim();
    const notes = [
      allergy && `Dị ứng / không ăn: ${allergy}`,
      table && `Bàn ${table}`,
      orderOptions.note.trim(),
    ]
      .filter(Boolean)
      .join(' · ');
    const place = await findQuote();
    const order = await api<Order>(`${conversationPath(conversationId)}/orders`, {
      method: 'POST',
      json: {
        fulfillment: way,
        items: cart.map(({ menu_item_id, qty, note }) => ({
          menu_item_id,
          qty,
          ...(note?.trim() && { note: note.trim() }),
        })),
        ...(orderOptions.time && { date: orderOptions.date || today, time: orderOptions.time }),
        ...(notes && { notes }),
        ...(place && { delivery_fee: place.fee ?? 0, delivery_km: place.km }),
        guest_name: profile.values.full_name,
        guest_phone: profile.values.phone,
      },
    });
    updateDraft({ cart: [], orderOptions: EMPTY_ORDER_OPTIONS });
    setOrder(order);
  };

  return (
    <div className="co-bill">
      <section className="co-bill-part" aria-label="Món đã chọn">
        <span className="co-bill-title">Món đã chọn</span>
        <ul className="co-bill-lines">
          {cart.map((line) => {
            const groups = isDrink(menu.find((item) => item.id === line.menu_item_id))
              ? DRINK_NOTES
              : FOOD_NOTES;
            return (
              <li key={line.menu_item_id} className="co-bill-line">
                <div className="co-bill-top">
                  <div className="co-qty" role="group" aria-label={`Số phần ${line.name}`}>
                    <button
                      type="button"
                      aria-label={`Bớt ${line.name}`}
                      onClick={() => setLine(line, line.qty - 1)}
                    >
                      −
                    </button>
                    <b aria-label={`${line.qty} phần`}>{line.qty}</b>
                    <button
                      type="button"
                      aria-label={`Thêm ${line.name}`}
                      onClick={() => setLine(line, line.qty + 1)}
                    >
                      +
                    </button>
                  </div>
                  <span className="co-bill-name">{line.name}</span>
                  <b className="co-bill-price">{formatMoney(line.price * line.qty)}</b>
                </div>
                <input
                  className="co-bill-note"
                  maxLength={200}
                  placeholder="Ghi chú món"
                  aria-label={`Ghi chú cho ${line.name}`}
                  value={line.note ?? ''}
                  onChange={(event) =>
                    updateDraft({ cart: setNote(cart, line.menu_item_id, event.target.value) })
                  }
                />
                <div className="co-bill-chips" role="group" aria-label={`Ghi chú nhanh cho ${line.name}`}>
                  {groups
                    .flatMap((group) => group.map((chip) => [chip, group] as const))
                    .map(([chip, group]) => {
                      const isOn = noteParts(line.note).some((part) => plain(part) === plain(chip));
                      return (
                        <button
                          key={chip}
                          type="button"
                          className={`co-nchip${isOn ? ' on' : ''}`}
                          aria-pressed={isOn}
                          onClick={() =>
                            updateDraft({
                              cart: setNote(cart, line.menu_item_id, toggleNote(line.note, chip, group)),
                            })
                          }
                        >
                          {chip}
                        </button>
                      );
                    })}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="co-bill-notes" role="group" aria-label="Ghi chú">
          {(hasFood || orderOptions.allergy.trim() !== '') && (
            <>
              <span className="co-bill-label warn">Dị ứng / không ăn được</span>
              <div className="co-bill-chips" role="group" aria-label="Dị ứng hay gặp">
                {CANNOT_EAT.map((chip) => {
                  const isOn = mentions(orderOptions.allergy, chip);
                  return (
                    <button
                      key={chip}
                      type="button"
                      className={`co-nchip${isOn ? ' on' : ''}`}
                      aria-pressed={isOn}
                      onClick={() => setOptions({ allergy: toggleCannotEat(orderOptions.allergy, chip) })}
                    >
                      {chip}
                    </button>
                  );
                })}
              </div>
              <input
                className="co-bill-note"
                maxLength={200}
                placeholder="Món khác khách không ăn được…"
                aria-label="Dị ứng / không ăn được"
                value={orderOptions.allergy}
                onChange={(event) => setOptions({ allergy: event.target.value })}
              />
            </>
          )}
          <span className="co-bill-label">Ghi chú thêm</span>
          <input
            className="co-bill-note"
            maxLength={300}
            placeholder="Muỗng đũa, dặn thêm…"
            aria-label="Ghi chú thêm"
            value={orderOptions.note}
            onChange={(event) => setOptions({ note: event.target.value })}
          />
        </div>
      </section>

      <section className="co-bill-part" aria-label="Nhận món">
        <span className="co-bill-title">Nhận món</span>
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
          <p className="co-fnb-hint">Khách thanh toán xong, địa chỉ khách tự chuyển sang tab Giao hàng.</p>
        )}
        {way === 'dine_in' && (
          <label className="co-bill-row">
            <span className="co-bill-label">Bàn số</span>
            <input
              className="co-input co-bill-small"
              maxLength={20}
              placeholder="Vd. A3"
              value={orderOptions.table}
              onChange={(event) => setOptions({ table: event.target.value })}
            />
          </label>
        )}
        <div className="co-bill-row">
          <span className="co-bill-label">{WHEN_LABEL[way]}</span>
          <button
            type="button"
            className={`co-choice${orderOptions.time ? '' : ' on'}`}
            aria-pressed={!orderOptions.time}
            onClick={() => setOptions({ time: '', date: '' })}
          >
            Làm ngay
          </button>
          <input
            className="co-input co-bill-small"
            type="time"
            step={300}
            aria-label={WHEN_LABEL[way]}
            value={orderOptions.time}
            onChange={(event) => setOptions({ time: event.target.value })}
          />
          {orderOptions.time && (
            <select
              className="co-input co-bill-small"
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
      </section>

      <section className="co-bill-total" aria-label="Tiền">
        <div>
          <span>Tiền món, {portions} phần</span>
          <b>{formatMoney(subtotal)}</b>
        </div>
        {way === 'delivery' && (
          <>
            <div>
              <span>
                Phí ship
                {quote?.km != null && `, ${quote.km.toLocaleString('vi-VN')} km`}
                {!quote && ' (tạm tính)'}
              </span>
              <b>{quote && quote.fee == null ? 'Chưa tính' : formatMoney(shipFee)}</b>
            </div>
            <div>
              <span>Tổng cộng</span>
              <b>{formatMoney(total)}</b>
            </div>
            {!quote && (
              <p className="co-bill-missing">
                {address
                  ? 'Chưa có vị trí của địa chỉ khách. Chọn ở tab Giao hàng để tính đúng phí ship.'
                  : 'Chưa có địa chỉ khách nên phí ship chỉ là tạm tính.'}
              </p>
            )}
            {quote && quote.fee == null && (
              <p className="co-bill-missing">Địa chỉ ngoài vùng giao: hỏi lại chủ quán về phí ship.</p>
            )}
          </>
        )}
        {missing.length > 0 && <p className="co-bill-missing">Còn thiếu {missing.join(', ')} của khách.</p>}
        <ActionButton
          className="primary co-make"
          title="Tạo đơn và bill QR thanh toán; nhân viên xem lại rồi tự bấm gửi khách."
          onAction={createOrder}
          successMessage="Đã tạo QR. Xem lại bill rồi bấm “Gửi khách”."
        >
          Tạo QR thanh toán · {formatMoney(total)}
        </ActionButton>
      </section>
    </div>
  );
}
