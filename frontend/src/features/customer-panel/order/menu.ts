import { queryOptions } from '@tanstack/react-query';
import { api } from '../../../shared/api/client';
import type { CartItem } from '../usePanelDraft';

export interface MenuItem {
  id: string;
  name: string;
  category: string | null;
  description: string | null;
  price: number | string;
}

const MAX_QUANTITY = 99;

export const menuQuery = queryOptions({
  queryKey: ['menu'],
  queryFn: () => api<MenuItem[]>('/api/v1/inbox/menu'),
});

export const categoryOf = (item: MenuItem) => item.category || 'Món';

/** Bỏ dấu để gõ "pho" vẫn ra "Phở". */
const withoutAccents = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();

export function filterMenu(menu: MenuItem[], category: string, search: string) {
  const query = withoutAccents(search.trim());
  return menu.filter(
    (item) => (!category || categoryOf(item) === category) && withoutAccents(item.name).includes(query),
  );
}

export const quantityOf = (cart: CartItem[], item: MenuItem) =>
  cart.find((line) => line.menu_item_id === item.id)?.qty ?? 0;

export function setQuantity(cart: CartItem[], item: MenuItem, quantity: number): CartItem[] {
  const qty = Math.max(0, Math.min(MAX_QUANTITY, quantity));
  if (!qty) return cart.filter((line) => line.menu_item_id !== item.id);
  if (quantityOf(cart, item))
    return cart.map((line) => (line.menu_item_id === item.id ? { ...line, qty } : line));
  return [...cart, { menu_item_id: item.id, name: item.name, price: Number(item.price), qty }];
}

/** Ghi chú riêng của một món trong giỏ (ít đá, không hành…). */
export const setNote = (cart: CartItem[], menuItemId: string, note: string): CartItem[] =>
  cart.map((line) => (line.menu_item_id === menuItemId ? { ...line, note } : line));

export const cartTotals = (cart: CartItem[]) => ({
  portions: cart.reduce((sum, line) => sum + line.qty, 0),
  subtotal: cart.reduce((sum, line) => sum + line.price * line.qty, 0),
});
