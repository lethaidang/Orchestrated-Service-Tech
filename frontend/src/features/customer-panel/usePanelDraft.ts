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
  /** Rỗng: tự chọn (đã chọn địa chỉ giao thì giao tận nơi, chưa thì mang về). */
  way: Fulfillment | '';
  /** YYYY-MM-DD; rỗng là hôm nay. */
  date: string;
  /** HH:MM; rỗng là làm ngay. */
  time: string;
  note: string;
  /** Số bàn khi khách ăn tại quán (in lên đơn). */
  table: string;
}

export const EMPTY_ORDER_OPTIONS: OrderOptions = { way: '', date: '', time: '', note: '', table: '' };

export interface PanelDraft {
  cart: CartItem[];
  /** Địa chỉ giao chọn ở tab Giao hàng; chưa lên đơn nên chưa có trên máy chủ. */
  delivery: DeliveryQuote | null;
  /** Địa chỉ khách (tab Khách) panel đã tự tìm trên bản đồ. Có mà delivery trống: địa chỉ không khớp vị trí nào. */
  located: string;
  orderOptions: OrderOptions;
  booking: BookingDraft;
  menuCategory: string;
  tab: PanelTab | '';
  /** Tab Món đang xem thực đơn hay phiếu gọi món. */
  orderView: 'menu' | 'sheet' | '';
}

const EMPTY_DRAFT: PanelDraft = {
  cart: [],
  delivery: null,
  located: '',
  orderOptions: EMPTY_ORDER_OPTIONS,
  booking: EMPTY_BOOKING,
  menuCategory: '',
  tab: '',
  orderView: '',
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
      orderView: saved.view || '',
    };
  } catch {
    return EMPTY_DRAFT; // bộ nhớ trình duyệt bị chặn hoặc dữ liệu hỏng
  }
}

function writeDraft(conversationId: string, draft: PanelDraft) {
  const { cart, delivery, located, orderOptions, booking, menuCategory, tab, orderView } = draft;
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
          view: orderView,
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
export const wayOf = (draft: Pick<PanelDraft, 'orderOptions' | 'delivery'>): Fulfillment =>
  draft.orderOptions.way || (draft.delivery ? 'delivery' : 'takeaway');
