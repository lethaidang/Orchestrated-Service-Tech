import { useEffect, useEffectEvent, useRef, useState } from 'react';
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
/** Khách hay nhắn nhiều tin liền nhau: chờ ngừng nhắn rồi mới đọc, để đỡ tốn lượt AI. */
const AUTO_WAIT_MS = 2500;
/** Mở chat cũ hơn mức này thì không tự đọc; nhân viên vẫn bấm nút được. */
const AUTO_MAX_AGE_MS = 24 * 60 * 60 * 1000;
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
  /** AI hết lượt hoặc quá tải: chỉ điền được phần dễ đọc. */
  ai_missed?: boolean;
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
  /** Giờ tin mới nhất khách gửi trong chat đang mở. */
  lastGuestAt: string | null;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Lần điền trước của AI cho từng khách, lưu trên máy cùng giỏ món: phần nhân viên chưa đụng tới thì lần sau AI được điền lại. */
interface AiFill {
  cart: CartItem[];
  order: OrderOptions;
  booking: BookingDraft;
  /** Đơn, lượt đặt bàn lúc điền. Đã có đơn / bàn mới thì khách đặt lại y như cũ vẫn được điền. */
  orderId: string;
  bookingId: string;
  /** Giờ tin khách cuối cùng đã tự đọc: mở lại chat không có tin mới thì không đọc lại. */
  readAt: string;
}
const NO_FILL: AiFill = {
  cart: [],
  order: EMPTY_ORDER_OPTIONS,
  booking: EMPTY_BOOKING,
  orderId: '',
  bookingId: '',
  readAt: '',
};
const fillKey = (conversationId: string) => `chatos.ai.${conversationId}`;
function readFill(conversationId: string): AiFill {
  try {
    return { ...NO_FILL, ...JSON.parse(localStorage.getItem(fillKey(conversationId)) || '{}') };
  } catch {
    return NO_FILL; // bộ nhớ trình duyệt bị chặn hoặc dữ liệu hỏng
  }
}
function saveFill(conversationId: string, changes: Partial<AiFill>) {
  try {
    localStorage.setItem(
      fillKey(conversationId),
      JSON.stringify({ ...readFill(conversationId), ...changes }),
    );
  } catch {
    /* bộ nhớ trình duyệt bị chặn: lần sau AI coi như chưa điền */
  }
}

/**
 * Tự chạy khi khách nhắn xong hoặc mở chat có tin mới; nút "✦ Tích hợp" để đọc lại ngay.
 * AI đọc đoạn chat (kể cả tin nhắn thoại đã chép lời) rồi điền đúng chỗ: thông tin khách,
 * giỏ món kèm ghi chú từng món, cách nhận / giờ / ghi chú đơn, và bản nháp đặt bàn.
 * Không tự lên đơn, giữ bàn hay gửi gì cho khách. Phần nhân viên đã sửa tay thì không ghi đè.
 */
export function useAnalyze(options: AnalyzeOptions) {
  const { conversationId, order, booking, setOrder, draft, updateDraft, profile, notify, lastGuestAt } =
    options;
  const [isSpinning, setIsSpinning] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Trạng thái lúc AI trả lời xong, không phải lúc bắt đầu đọc: trong lúc chờ nhân viên có thể đã sửa hoặc đã lên đơn.
  const live = useRef({ order, booking, draft });
  useEffect(() => {
    live.current = { order, booking, draft };
  }, [order, booking, draft]);

  const spinWhile = async (task: () => Promise<void>) => {
    setIsSpinning(true);
    // Quay đủ lâu để nhân viên kịp thấy là panel vừa được cập nhật.
    await Promise.all([task(), wait(MIN_SPIN_MS)]);
    setIsSpinning(false);
  };

  const readChat = async (isAuto: boolean) => {
    if (!isAuto) notify('AI đang đọc đoạn chat và tích hợp thông tin…');
    try {
      await profile.flushPending(); // chữ nhân viên vừa gõ được lưu trước, AI không ghi đè
      const result = await api<AnalyzeResult>(`${conversationPath(conversationId!)}/analyze`, {
        method: 'POST',
      });
      await profile.loadIntegrated(!isAuto); // tự chạy: không đổi ô nhân viên đang gõ
      const { order, booking, draft } = live.current;
      const ai = readFill(conversationId!);
      const orderId = order?.id ?? '';
      const bookingId = booking?.id ?? '';
      const isSameOrder = ai.orderId === orderId;
      const isSameBooking = ai.bookingId === bookingId;
      const fill: Partial<AiFill> = {};
      const changes: Partial<PanelDraft> = {};
      const filled = ['thông tin khách'];
      // Đơn cũ đã xong (khách quay lại đặt tiếp) không chặn: mở khung lên đơn mới với món AI chọn.
      const canDraftOrder = !isOrderOpen(order?.status);

      const cart = result.cart ?? [];
      // Chỉ điền khi giỏ trống hoặc vẫn y như AI chọn lần trước, để không đè món nhân viên đã chọn.
      const isStaffCart = draft.cart.length > 0 && !same(draft.cart, ai.cart);
      // Tự chạy mà AI vẫn đọc ra như lần trước: thôi, để không điền lại phần nhân viên vừa xoá.
      const isNews = (next: unknown, before: unknown, isSameRecord: boolean) =>
        !isAuto || !isSameRecord || !same(next, before);
      if (cart.length && canDraftOrder && !isStaffCart && isNews(cart, ai.cart, isSameOrder)) {
        if (order) setOrder(null);
        fill.cart = cart;
        fill.orderId = orderId;
        changes.cart = cart;
        filled.push(`${cart.reduce((sum, item) => sum + item.qty, 0)} phần món trong giỏ`);
      }

      const wanted = result.order;
      const options = draft.orderOptions;
      if (wanted && canDraftOrder && (same(options, EMPTY_ORDER_OPTIONS) || same(options, ai.order))) {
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
        if (isNews(next, ai.order, isSameOrder)) {
          fill.order = next;
          fill.orderId = orderId;
          changes.orderOptions = next;
          if (wanted.fulfillment)
            filled.push(WAY_LABEL[wanted.fulfillment] + (wanted.time ? ` lúc ${wanted.time}` : ''));
        }
      }

      const asked = result.booking;
      const current = draft.booking;
      if (asked && !booking && (same(current, EMPTY_BOOKING) || same(current, ai.booking))) {
        const next: BookingDraft = {
          ...EMPTY_BOOKING,
          date: asked.date ?? '',
          time: asked.time ?? '',
          people: asked.people ?? EMPTY_BOOKING.people,
          area: asked.area ?? '',
          note: asked.note ?? '',
        };
        if (isNews(next, ai.booking, isSameBooking)) {
          fill.booking = next;
          fill.bookingId = bookingId;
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
          // Khách chỉ đặt bàn: mở luôn tab Đặt bàn. Tự chạy thì không giật khỏi tab nhân viên đã chọn.
          if (!changes.cart && !draft.cart.length && (!isAuto || !draft.tab)) changes.tab = 'book';
        }
      }

      saveFill(conversationId!, fill);
      if (Object.keys(changes).length) updateDraft(changes);
      if (!isAuto && result.ai_missed)
        notify(
          'AI đang bận nên chỉ điền được phần dễ đọc. Kiểm tra từng ô, hoặc bấm “Tích hợp” lại sau ít phút.',
          true,
        );
      else if (!isAuto || filled.length > 1)
        notify(
          `${isAuto ? 'AI tự điền' : 'Đã tích hợp'}: ${filled.join(', ')}. Kiểm tra lại rồi bấm lên đơn / giữ bàn.`,
        );
    } catch (error) {
      if (isAuto) return; // lần khách nhắn sau sẽ đọc lại; nhân viên vẫn bấm nút được
      const isUnavailable = error instanceof ApiError && error.status === 404;
      notify(
        isUnavailable
          ? 'AI tóm tắt chưa sẵn sàng trên máy chủ, thử lại sau.'
          : `Tích hợp chưa thành công: ${errorMessage(error)}`,
        true,
      );
    }
  };

  const autoRead = useEffectEvent(() => {
    if (isSpinning) return scheduleRead();
    // Ghi mốc lúc đọc thật: sang chat khác trước khi kịp đọc thì mở lại vẫn đọc.
    saveFill(conversationId!, { readAt: lastGuestAt ?? '' });
    void spinWhile(() => readChat(true));
  });
  const scheduleRead = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => autoRead(), AUTO_WAIT_MS);
  };
  // Mở chat có tin mới chưa đọc, và mỗi khi khách nhắn thêm.
  const onNewMessage = useEffectEvent((sentAt: string) => {
    if (readFill(conversationId!).readAt === sentAt) return;
    if (Date.now() - Date.parse(sentAt) > AUTO_MAX_AGE_MS) return;
    scheduleRead();
  });
  useEffect(() => {
    if (conversationId && lastGuestAt) onNewMessage(lastGuestAt);
  }, [conversationId, lastGuestAt]);
  useEffect(() => () => clearTimeout(timer.current), []);

  return {
    isSpinning,
    analyze: () => {
      if (conversationId && !isSpinning) void spinWhile(() => readChat(false));
    },
    /** AI vừa cập nhật tóm tắt ở máy chủ: quay nhẹ để báo. */
    showActivity: () => {
      if (profile.isIntegrated && !isSpinning) void spinWhile(async () => {});
    },
  };
}
