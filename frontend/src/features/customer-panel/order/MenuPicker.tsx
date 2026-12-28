import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { errorMessage } from '../../../shared/lib/errors';
import { formatMoney } from '../../../shared/lib/format';
import { Icon } from '../../../shared/ui/Icon';
import { usePanel } from '../PanelContext';
import { CartSummary } from './CartSummary';
import { categoryOf, filterMenu, menuQuery, quantityOf, setQuantity, type MenuItem } from './menu';

const NO_ITEMS: MenuItem[] = [];

export function MenuPicker() {
  const { draft, updateDraft } = usePanel();
  const { data: menu = NO_ITEMS, error, isPending } = useQuery(menuQuery);
  const [search, setSearch] = useState('');
  const categories = [...new Set(menu.map(categoryOf))];
  // Nhóm món đã lưu có thể không còn trong thực đơn mới.
  const category = categories.includes(draft.menuCategory) ? draft.menuCategory : '';
  const items = filterMenu(menu, category, search);

  return (
    <div className="co-pick">
      {/* Phiếu gọi món ở trên: AI vừa tích hợp thì nhân viên xem lại phiếu trước, thiếu món mới chọn thêm bên dưới. */}
      <CartSummary />
      <div className="co-menu-hero">
        <div className="co-menu-title">
          <Icon name="dish" />
          <strong>Thực đơn</strong>
        </div>
        <input
          className="co-input co-dish-find"
          type="search"
          placeholder={menu.length ? `Tìm trong ${menu.length} món` : 'Tìm món'}
          aria-label="Tìm món"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      <div className="co-cat-chips">
        {['', ...categories].map((name) => (
          <button
            key={name}
            type="button"
            className={`co-btn chip${name === category ? ' on' : ''}`}
            aria-pressed={name === category}
            onClick={() => updateDraft({ menuCategory: name })}
          >
            {name || 'Tất cả'}
          </button>
        ))}
      </div>
      <div className="co-menu-grid">
        {isPending && <p className="co-fnb-hint">Đang tải thực đơn…</p>}
        {error && <p className="co-fnb-hint bad">Không tải được thực đơn: {errorMessage(error)}</p>}
        {!isPending && !error && !menu.length && <p className="co-fnb-hint">Thực đơn chưa có món nào.</p>}
        {menu.length > 0 && !items.length && (
          <p className="co-fnb-hint">Không có món nào khớp “{search.trim()}”.</p>
        )}
        {items.map((item) => (
          <FoodCard
            key={item.id}
            item={item}
            quantity={quantityOf(draft.cart, item)}
            onChange={(quantity) => updateDraft({ cart: setQuantity(draft.cart, item, quantity) })}
          />
        ))}
      </div>
    </div>
  );
}

interface FoodCardProps {
  item: MenuItem;
  quantity: number;
  onChange: (quantity: number) => void;
}

function FoodCard({ item, quantity, onChange }: FoodCardProps) {
  return (
    <div className={`co-food${quantity ? ' picked' : ''}`}>
      <strong className="co-food-name">{item.name}</strong>
      {item.description && <span className="co-food-desc">{item.description}</span>}
      <div className="co-food-foot">
        <b className="co-food-price">{formatMoney(item.price)}</b>
        <div className="co-food-qty">
          {quantity > 0 && (
            <>
              <button
                type="button"
                className="co-btn"
                aria-label={`Bớt ${item.name}`}
                onClick={() => onChange(quantity - 1)}
              >
                −
              </button>
              <b>{quantity}</b>
            </>
          )}
          <button
            type="button"
            className="co-btn primary"
            aria-label={`Thêm ${item.name}`}
            onClick={() => onChange(quantity + 1)}
          >
            +
          </button>
        </div>
      </div>
    </div>
  );
}
