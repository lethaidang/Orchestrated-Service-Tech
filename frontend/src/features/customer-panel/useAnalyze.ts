import { useRef, useState } from 'react';
import { api, ApiError } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';
import type { Notify } from '../../shared/ui/notice';
import { isOrderOpen } from '../inbox/labels';
import { conversationPath } from '../inbox/queries';
import type { Booking, Fulfillment, Order } from '../inbox/types';
import { EMPTY_BOOKING, type BookingDraft } from './booking/bookingDraft';
import { formatDayMonth } from './booking/bookingTime';
import type { GuestProfileState } from './useGuestProfile';
import {
  EMPTY_ORDER_OPTIONS,
  type CartItem,
  type OrderOptions,
  type PanelDraft,
  type PanelDraftState,
} from './usePanelDraft';

const MIN_SPIN_MS = 900;
const CANNOT_EAT = /dị ứng|di ung|không ăn|khong an|ko ăn|kiêng|kieng|ăn chay|an chay/i;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Cách nhận món, giờ hẹn, ghi chú đơn AI đọc được trong chat. */
interface AnalyzedOrder {
  fulfillment: Fulfillment | null;
  date: string | null;
  time: string | null;
  note: string | null;
}
/** Bản nháp đặt bàn AI đọc được trong chat (chưa giữ bàn). */
interface AnalyzedBooking {
  date: string | null;
  time: string | null;
  people: number | null;
  area: string | null;
  note: string | null;
}
interface AnalyzeResult {
  cart?: CartItem[];
  order?: AnalyzedOrder | null;
  booking?: AnalyzedBooking | null;
}

const WAY_LABEL: Record<Fulfillment, string> = {
  delivery: 'giao tận nơi',
  takeaway: 'mang về',
  dine_in: 'ăn tại quán',
};

interface AnalyzeOptions extends PanelDraftState {
  conversationId: string | null;
  order: Order | null;
  booking: Booking | null;
  setOrder: (order: Order | null) => void;
  profile: GuestProfileState;
  notify: Notify;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Nút "✦ Tích hợp": AI đọc đoạn chat (kể cả tin nhắn thoại đã chép lời) rồi điền đúng chỗ: thông tin khách,
 * giỏ món kèm ghi chú từng món, cách nhận / giờ / ghi chú đơn, và bản nháp đặt bàn.
 * Không tự lên đơn, giữ bàn hay gửi gì cho khách. Phần nhân viên đã sửa tay thì không ghi đè.
 */
export function useAnalyze(options: AnalyzeOptions) {
  const { conversationId, order, booking, setOrder, draft, updateDraft, profile, notify } = options;
  const [isSpinning, setIsSpinning] = useState(false);
  // Lần điền trước của AI: phần nhân viên chưa đụng tới thì lần sau AI được điền lại.
  const aiCart = useRef('');
  const aiOrder = useRef<OrderOptions>(EMPTY_ORDER_OPTIONS);
  const aiBooking = useRef<BookingDraft>(EMPTY_BOOKING);

  const spinWhile = async (task: () => Promise<void>) => {
    setIsSpinning(true);
    // Quay đủ lâu để nhân viên kịp thấy là panel vừa được cập nhật.
    await Promise.all([task(), wait(MIN_SPIN_MS)]);
    setIsSpinning(false);
  };

  const readChat = async () => {
    notify('AI đang đọc đoạn chat và tích hợp thông tin…');
    try {
      await profile.flushPending(); // chữ nhân viên vừa gõ được lưu trước, AI không ghi đè
      const result = await api<AnalyzeResult>(`${conversationPath(conversationId!)}/analyze`, {
        method: 'POST',
      });
      await profile.loadIntegrated();
      const changes: Partial<PanelDraft> = {};
      const filled = ['thông tin khách'];
      // Đơn cũ đã xong (khách quay lại đặt tiếp) không chặn: mở khung lên đơn mới với món AI chọn.
      const canDraftOrder = !isOrderOpen(order?.status);

      const cart = result.cart ?? [];
      // Chỉ điền khi giỏ trống hoặc vẫn y như AI chọn lần trước, để không đè món nhân viên đã chọn.
      const isStaffCart = draft.cart.length > 0 && JSON.stringify(draft.cart) !== aiCart.current;
      if (cart.length && canDraftOrder && !isStaffCart) {
        if (order) setOrder(null);
        aiCart.current = JSON.stringify(cart);
        changes.cart = cart;
        filled.push(`${cart.reduce((sum, item) => sum + item.qty, 0)} phần món trong giỏ`);
      }

      const wanted = result.order;
      const options = draft.orderOptions;
      if (wanted && canDraftOrder && (same(options, EMPTY_ORDER_OPTIONS) || same(options, aiOrder.current))) {
        // Vế nói về dị ứng / món không ăn được → ô "Dị ứng / không ăn được", phần còn lại → ghi chú thêm.
        const clauses = (wanted.note ?? '')
          .split(/\s*·\s*/)
          .map((clause) => clause.trim())
          .filter(Boolean);
        const next: OrderOptions = {
          way: wanted.fulfillment ?? '',
          date: wanted.date ?? '',
          time: wanted.time ?? '',
          note: clauses.filter((clause) => !CANNOT_EAT.test(clause)).join(' · '),
          table: '',
          allergy: clauses.filter((clause) => CANNOT_EAT.test(clause)).join(', '),
        };
        aiOrder.current = next;
        changes.orderOptions = next;
        if (wanted.fulfillment)
          filled.push(WAY_LABEL[wanted.fulfillment] + (wanted.time ? ` lúc ${wanted.time}` : ''));
      }

      const asked = result.booking;
      const current = { ...draft.booking, freeTables: null };
      if (asked && !booking && (same(current, EMPTY_BOOKING) || same(current, aiBooking.current))) {
        const next: BookingDraft = {
          ...EMPTY_BOOKING,
          date: asked.date ?? '',
          time: asked.time ?? '',
          people: asked.people ?? EMPTY_BOOKING.people,
          area: asked.area ?? '',
          note: asked.note ?? '',
        };
        aiBooking.current = next;
        changes.booking = next;
        filled.push(
          [
            'đặt bàn',
            asked.people && `${asked.people} người`,
            asked.time,
            asked.date && formatDayMonth(asked.date),
          ]
            .filter(Boolean)
            .join(' '),
        );
        // Khách chỉ đặt bàn: mở luôn tab Đặt bàn.
        if (!changes.cart && !draft.cart.length) changes.tab = 'book';
      }

      if (Object.keys(changes).length) updateDraft(changes);
      notify(`Đã tích hợp: ${filled.join(', ')}. Kiểm tra lại rồi bấm lên đơn / giữ bàn.`);
    } catch (error) {
      const isUnavailable = error instanceof ApiError && error.status === 404;
      notify(
        isUnavailable
          ? 'AI tóm tắt chưa sẵn sàng trên máy chủ, thử lại sau.'
          : `Tích hợp chưa thành công: ${errorMessage(error)}`,
        true,
      );
    }
  };

  return {
    isSpinning,
    analyze: () => {
      if (conversationId && !isSpinning) void spinWhile(readChat);
    },
    /** AI vừa cập nhật tóm tắt ở máy chủ: quay nhẹ để báo. */
    showActivity: () => {
      if (profile.isIntegrated && !isSpinning) void spinWhile(async () => {});
    },
  };
}
