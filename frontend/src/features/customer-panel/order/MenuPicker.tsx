import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { errorMessage } from '../../../shared/lib/errors';
import { formatMoney } from '../../../shared/lib/format';
import { usePanel } from '../PanelContext';
import { CartSummary } from './CartSummary';
import {
  cartTotals,
  categoryOf,
  filterMenu,
  menuQuery,
  quantityOf,
  setQuantity,
  type MenuItem,
} from './menu';

const NO_ITEMS: MenuItem[] = [];

/** Tab Món một màn: thực đơn ở trên; món đã chọn kèm ghi chú, dị ứng, cách nhận và nút tạo QR ngay bên dưới. */
export function MenuPicker() {
  const { draft } = usePanel();
  const { portions, subtotal } = cartTotals(draft.cart);
  const picked = useRef<HTMLDivElement>(null);

  return (
    <div className="co-mon">
      <MenuList />
      {portions > 0 && (
        <>
          <button
            type="button"
            className="co-mon-bar"
            onClick={() => picked.current?.scrollIntoView({ block: 'start' })}
          >
            <span className="co-mon-bar-count">{portions} phần</span>
            <b>{formatMoney(subtotal)}</b>
            <span className="co-mon-bar-go">Xem món đã chọn</span>
          </button>
          <div ref={picked}>
            <CartSummary />
          </div>
        </>
      )}
    </div>
  );
}

function MenuList() {
  const { draft, updateDraft } = usePanel();
  const { data: menu = NO_ITEMS, error, isPending } = useQuery(menuQuery);
  const [search, setSearch] = useState('');
  const categories = [...new Set(menu.map(categoryOf))];
  // Nhóm món đã lưu có thể không còn trong thực đơn mới.
  const category = categories.includes(draft.menuCategory) ? draft.menuCategory : '';
  const items = filterMenu(menu, category, search);

  return (
    <>
      <label className="co-mon-find">
        <svg viewBox="0 0 24 24" className="co-icon" aria-hidden="true">
          <path d="M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3" />
        </svg>
        <input
          type="search"
          placeholder={menu.length ? `Tìm ${menu.length} món, gõ không dấu được` : 'Tìm món'}
          aria-label="Tìm món"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      <div className="co-mon-cats" role="group" aria-label="Nhóm món">
        {['', ...categories].map((name) => (
          <button
            key={name}
            type="button"
            className={`co-choice${name === category ? ' on' : ''}`}
            aria-pressed={name === category}
            onClick={() => updateDraft({ menuCategory: name })}
          >
            {name || 'Tất cả'}
          </button>
        ))}
      </div>
      {isPending && <p className="co-fnb-hint">Đang tải thực đơn…</p>}
      {error && <p className="co-fnb-hint bad">Không tải được thực đơn: {errorMessage(error)}</p>}
      {!isPending && !error && !menu.length && <p className="co-fnb-hint">Thực đơn chưa có món nào.</p>}
      {menu.length > 0 && !items.length && (
        <p className="co-fnb-hint">Không có món nào khớp “{search.trim()}”.</p>
      )}
      <ul className="co-mon-list">
        {items.map((item) => (
          <MenuRow
            key={item.id}
            item={item}
            quantity={quantityOf(draft.cart, item)}
            onChange={(quantity) => updateDraft({ cart: setQuantity(draft.cart, item, quantity) })}
          />
        ))}
      </ul>
    </>
  );
}

interface MenuRowProps {
  item: MenuItem;
  quantity: number;
  onChange: (quantity: number) => void;
}

function MenuRow({ item, quantity, onChange }: MenuRowProps) {
  return (
    <li className={`co-mon-row${quantity ? ' picked' : ''}`}>
      <div className="co-mon-row-text">
        <div className="co-mon-row-head">
          <strong>{item.name}</strong>
          <b>{formatMoney(item.price)}</b>
        </div>
        {item.description && <span>{item.description}</span>}
      </div>
      {quantity > 0 ? (
        <div className="co-qty" role="group" aria-label={`Số phần ${item.name}`}>
          <button type="button" aria-label={`Bớt ${item.name}`} onClick={() => onChange(quantity - 1)}>
            −
          </button>
          <b>{quantity}</b>
          <button type="button" aria-label={`Thêm ${item.name}`} onClick={() => onChange(quantity + 1)}>
            +
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="co-mon-add"
          aria-label={`Thêm ${item.name}`}
          onClick={() => onChange(1)}
        >
          +
        </button>
      )}
    </li>
  );
}
