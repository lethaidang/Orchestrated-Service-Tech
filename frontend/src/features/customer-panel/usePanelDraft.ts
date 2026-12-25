import { useCallback, useRef, useState } from 'react';
import type { DeliveryQuote } from './delivery/mapApi';

export type PanelTab = 'guest' | 'order' | 'ship' | 'book';

export interface CartItem {
  menu_item_id: string;
  name: string;
  price: number;
  qty: number;
}

export interface PanelDraft {
  cart: CartItem[];
  /** Địa chỉ giao chọn ở tab Giao hàng; chưa lên đơn nên chưa có trên máy chủ. */
  delivery: DeliveryQuote | null;
  menuCategory: string;
  tab: PanelTab | '';
}

const EMPTY_DRAFT: PanelDraft = { cart: [], delivery: null, menuCategory: '', tab: '' };
const storageKey = (conversationId: string) => `chatos.cart.${conversationId}`;

function readDraft(conversationId: string | null): PanelDraft {
  if (!conversationId) return EMPTY_DRAFT;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(conversationId)) || 'null');
    if (!Array.isArray(saved?.cart)) return EMPTY_DRAFT;
    return {
      cart: saved.cart,
      delivery: saved.dShip || null,
      menuCategory: saved.menuCat || '',
      tab: saved.tab || '',
    };
  } catch {
    return EMPTY_DRAFT; // bộ nhớ trình duyệt bị chặn hoặc dữ liệu hỏng
  }
}

function writeDraft(conversationId: string, { cart, delivery, menuCategory, tab }: PanelDraft) {
  try {
    if (cart.length || delivery || tab)
      // Giữ tên trường của bản cũ để giỏ món đang chọn dở không mất khi cập nhật trang.
      localStorage.setItem(
        storageKey(conversationId),
        JSON.stringify({ cart, dShip: delivery, menuCat: menuCategory, tab }),
      );
    else localStorage.removeItem(storageKey(conversationId));
  } catch {
    /* bộ nhớ trình duyệt bị chặn: vẫn dùng được trong lần mở này */
  }
}

/** Phần nhân viên đang làm dở với một khách, lưu trên máy nên tải lại trang vẫn còn. */
export function usePanelDraft(conversationId: string | null) {
  const [draft, setDraft] = useState(() => readDraft(conversationId));
  const latest = useRef(draft);

  const updateDraft = useCallback(
    (changes: Partial<PanelDraft>) => {
      latest.current = { ...latest.current, ...changes };
      // Ghi ngay, không chờ vẽ lại: thao tác có thể xong sau khi nhân viên đã sang chat khác.
      if (conversationId) writeDraft(conversationId, latest.current);
      setDraft(latest.current);
    },
    [conversationId],
  );

  return { draft, updateDraft };
}

export type PanelDraftState = ReturnType<typeof usePanelDraft>;
