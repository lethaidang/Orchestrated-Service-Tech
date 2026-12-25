import { describe, expect, it } from 'vitest';
import { cartTotals, filterMenu, setQuantity, type MenuItem } from './menu';

const pho: MenuItem = {
  id: 'pho',
  name: 'Phở bò tái',
  category: 'Món chính',
  description: null,
  price: '65000',
};
const tra: MenuItem = { id: 'tra', name: 'Trà đào', category: null, description: null, price: 35000 };

describe('thực đơn và giỏ món', () => {
  it('tìm món không cần gõ dấu', () => {
    expect(filterMenu([pho, tra], '', 'pho bo')).toEqual([pho]);
    expect(filterMenu([pho, tra], '', 'ĐÀO')).toEqual([tra]);
    expect(filterMenu([pho, tra], 'Món', '')).toEqual([tra]);
  });

  it('thêm, đổi số lượng rồi bỏ món', () => {
    let cart = setQuantity([], pho, 2);
    expect(cart).toEqual([{ menu_item_id: 'pho', name: 'Phở bò tái', price: 65000, qty: 2 }]);
    cart = setQuantity(setQuantity(cart, tra, 1), pho, 3);
    expect(cartTotals(cart)).toEqual({ portions: 4, subtotal: 230000 });
    expect(setQuantity(cart, pho, 0).map((line) => line.menu_item_id)).toEqual(['tra']);
  });

  it('giới hạn 99 phần', () => {
    expect(setQuantity([], pho, 500)[0].qty).toBe(99);
  });
});
