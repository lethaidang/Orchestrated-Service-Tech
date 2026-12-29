import { useCallback, useRef, useState } from 'react';
import type { Fulfillment } from '../inbox/types';
import { EMPTY_BOOKING, type BookingDraft } from './booking/bookingDraft';
import type { DeliveryQuote } from './delivery/mapApi';

export type PanelTab = 'guest' | 'order' | 'ship' | 'book';

export interface CartItem {
  menu_item_id: string;
  name: string;
  price: number;
  qty: number;
  /** Yêu cầu riêng cho món: ít đá, không hành… (in lên đơn và bill). */
  note?: string;
}

/** Cách nhận món, giờ hẹn, ghi chú chung của đơn đang lên. */
export interface OrderOptions {
  /** Rỗng: mang về. */
  way: Fulfillment | '';
  /** YYYY-MM-DD; rỗng là hôm nay. */
  date: string;
  /** HH:MM; rỗng là làm ngay. */
  time: string;
  note: string;
  /** Số bàn khi khách ăn tại quán (in lên đơn). */
  table: string;
  /** Dị ứng / món khách không ăn được (in đầu ghi chú đơn cho bếp). */
  allergy: string;
}

export const EMPTY_ORDER_OPTIONS: OrderOptions = {
  way: '',
  date: '',
  time: '',
  note: '',
  table: '',
  allergy: '',
};

export interface PanelDraft {
  cart: CartItem[];
  /** Vị trí đã chọn cho địa chỉ giao của đơn: toạ độ, số phút để vẽ bản đồ và đặt tài xế (địa chỉ, km, phí lưu ở đơn). */
  delivery: DeliveryQuote | null;
  /** Địa chỉ khách (tab Khách) panel đã tự tìm sau khi khách thanh toán đơn giao. Đơn vẫn chưa có địa chỉ: không khớp vị trí nào. */
  located: string;
  orderOptions: OrderOptions;
  booking: BookingDraft;
  menuCategory: string;
  tab: PanelTab | '';
}

const EMPTY_DRAFT: PanelDraft = {
  cart: [],
  delivery: null,
  located: '',
  orderOptions: EMPTY_ORDER_OPTIONS,
  booking: EMPTY_BOOKING,
  menuCategory: '',
  tab: '',
};
const storageKey = (conversationId: string) => `chatos.cart.${conversationId}`;
const isEmpty = (value: object, empty: object) => JSON.stringify(value) === JSON.stringify(empty);

function readDraft(conversationId: string | null): PanelDraft {
  if (!conversationId) return EMPTY_DRAFT;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(conversationId)) || 'null');
    if (!Array.isArray(saved?.cart)) return EMPTY_DRAFT;
    return {
      cart: saved.cart,
      delivery: saved.dShip || null,
      located: saved.located || '',
      orderOptions: { ...EMPTY_ORDER_OPTIONS, ...saved.order },
      booking: { ...EMPTY_BOOKING, ...saved.booking, freeTables: null },
      menuCategory: saved.menuCat || '',
      tab: saved.tab || '',
    };
  } catch {
    return EMPTY_DRAFT; // bộ nhớ trình duyệt bị chặn hoặc dữ liệu hỏng
  }
}

function writeDraft(conversationId: string, draft: PanelDraft) {
  const { cart, delivery, located, orderOptions, booking, menuCategory, tab } = draft;
  const order = isEmpty(orderOptions, EMPTY_ORDER_OPTIONS) ? undefined : orderOptions;
  const { freeTables: _checked, ...bookingChoice } = booking;
  const bookingSaved = isEmpty(booking, EMPTY_BOOKING) ? undefined : bookingChoice;
  try {
    if (cart.length || delivery || located || tab || order || bookingSaved)
      // Giữ tên trường của bản cũ để giỏ món đang chọn dở không mất khi cập nhật trang.
      localStorage.setItem(
        storageKey(conversationId),
        JSON.stringify({
          cart,
          dShip: delivery,
          located,
          menuCat: menuCategory,
          tab,
          order,
          booking: bookingSaved,
        }),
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

/** Cách nhận món thật sự sẽ dùng khi lên đơn. */
export const wayOf = (draft: Pick<PanelDraft, 'orderOptions'>): Fulfillment =>
  draft.orderOptions.way || 'takeaway';
