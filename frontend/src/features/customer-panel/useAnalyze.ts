import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { api, ApiError } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';
import type { Notify } from '../../shared/ui/notice';
import { isOrderOpen } from '../inbox/labels';
import { conversationPath } from '../inbox/queries';
import type { Booking, Fulfillment, Order } from '../inbox/types';
import { EMPTY_BOOKING, type BookingDraft } from './booking/bookingDraft';
import { formatDayMonth } from './booking/bookingTime';
import { locateAddress } from './delivery/mapApi';
import { mergeBooking, mergeCart, mergeOptions } from './followGuest';
import { patchOrder } from './order/orderApi';
import type { GuestProfileState, ProfileValues } from './useGuestProfile';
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
/** Chỗ khách muốn đổi ở đơn chưa trả tiền / bàn đang giữ. applied: máy chủ đã sửa (chỉ khi nhân viên bấm nút). */
interface RecordEdit<T> {
  code: string;
  changes: string[];
  problems: string[];
  applied: boolean;
  record: T | null;
}
interface AnalyzeResult {
  /** Khách vừa đồng ý chốt: máy chủ đã làm như nhân viên bấm nút, panel cũng điền theo khách. */
  agreed?: boolean;
  /** Cài đặt quán giao hết cho AI: máy chủ tự lên đơn, gửi QR, giữ bàn khi khách chốt. */
  auto?: boolean;
  order_edit?: (RecordEdit<Order> & { locate: string | null }) | null;
  booking_edit?: RecordEdit<Booking> | null;
  /** Khách đưa tên / SĐT / địa chỉ khác ô lễ tân đã gõ: chờ bấm nút mới đổi. */
  contact_waiting?: { field: keyof ProfileValues; value: string }[];
  /** Đơn đã trả tiền còn mang tên / SĐT cũ: máy không tự sửa, lễ tân xử lý. */
  old_contact_orders?: string[];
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
  setBooking: (booking: Booking | null) => void;
  profile: GuestProfileState;
  notify: Notify;
  /** Giờ tin mới nhất khách gửi trong chat đang mở. */
  lastGuestAt: string | null;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const PROFILE_LABEL: [keyof ProfileValues, string][] = [
  ['full_name', 'họ tên'],
  ['phone', 'SĐT'],
  ['address', 'địa chỉ'],
];
/** Đơn còn sửa được theo ý khách: chưa trả tiền, khách chưa báo chuyển khoản, món chưa xong (máy chủ kiểm tra lại). */
const canEditOrder = (order: Order | null) =>
  order !== null &&
  (order.status === 'confirmed' || order.status === 'preparing') &&
  order.payment_status !== 'paid' &&
  !order.transfer_claimed_at;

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
 * Khách đồng ý chốt thì lần tự chạy đó làm như bấm nút (đổi cả ô lễ tân đã gõ, sửa đơn chưa trả tiền / bàn đang giữ).
 * AI đọc đoạn chat (kể cả tin nhắn thoại đã chép lời) rồi điền đúng chỗ: thông tin khách,
 * giỏ món kèm ghi chú từng món, cách nhận / giờ / ghi chú đơn, và bản nháp đặt bàn.
 * Không tự lên đơn, giữ bàn hay gửi gì cho khách. Bấm lại sau khi khách đổi ý: chỗ khách đổi thì đổi theo, chỗ khác giữ
 * nguyên phần nhân viên đã sửa (xem followGuest.ts); đơn chưa trả tiền và bàn đang giữ cũng được sửa theo.
 */
export function useAnalyze(options: AnalyzeOptions) {
  const { conversationId, order, booking, setOrder, setBooking } = options;
  const { draft, updateDraft, profile, notify, lastGuestAt } = options;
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

  /** Đơn giao đổi địa chỉ, hoặc đổi từ mang về sang giao: tính lại km và phí ship trên bản đồ, tổng bill đổi theo. */
  const updateShip = async (order: Order, address: string) => {
    const quote = await locateAddress(address).catch(() => null);
    const failed = `Chưa tính được phí ship tới “${address}”: chọn địa chỉ ở tab Giao hàng.`;
    try {
      if (quote) updateDraft({ located: address, delivery: quote });
      setOrder(
        await patchOrder(
          order.id,
          quote
            ? {
                delivery_km: quote.km,
                delivery_fee: quote.fee ?? 0,
                ...(order.address && { address: quote.address }),
              }
            : { delivery_km: null }, // km cũ là của địa chỉ cũ: bill nhắc phí ship chỉ là tạm tính
        ),
      );
    } catch {
      return failed;
    }
    return quote ? '' : failed;
  };

  const readChat = async (isAuto: boolean) => {
    if (!isAuto) notify('AI đang đọc đoạn chat và tích hợp thông tin…');
    try {
      await profile.flushPending(); // chữ nhân viên vừa gõ được lưu trước, AI không ghi đè
      const opened = live.current;
      const editing = canEditOrder(opened.order) ? opened.order : null;
      const result = await api<AnalyzeResult>(`${conversationPath(conversationId!)}/analyze`, {
        method: 'POST',
        json: {
          order_id: editing?.id,
          booking_id: opened.booking?.status === 'booked' ? opened.booking.id : undefined,
          apply: !isAuto, // tự chạy chỉ báo khách muốn đổi gì; sửa đơn / bàn là khi nhân viên bấm nút
        },
      });
      const isApplied = !isAuto || result.agreed === true;
      const profileBefore = profile.values;
      const profileNow = await profile.loadIntegrated(isApplied); // chưa chốt mà tự chạy: không đổi ô nhân viên đang gõ
      const { order, booking, draft } = live.current;
      const ai = readFill(conversationId!);
      const orderId = order?.id ?? '';
      const bookingId = booking?.id ?? '';
      const isSameOrder = ai.orderId === orderId;
      const isSameBooking = ai.bookingId === bookingId;
      const fill: Partial<AiFill> = {};
      const changes: Partial<PanelDraft> = {};
      const filled = ['thông tin khách'];
      const changed: string[] = PROFILE_LABEL.filter(
        // lần đầu điền thì gọi chung là "thông tin khách"; lần sau kể rõ ô nào vừa đổi, vừa thêm
        ([field]) =>
          (profile.isIntegrated || profileBefore[field].trim()) && profileBefore[field] !== profileNow[field],
      ).map(([field, label]) => `${label} ${profileNow[field]}`);
      const warnings: string[] = (result.old_contact_orders ?? []).map(
        (code) => `Đơn ${code} đã trả tiền nên vẫn ghi tên, SĐT cũ: báo người giao theo tab Khách.`,
      );
      if (
        isOrderOpen(order?.status) &&
        !editing &&
        order?.address &&
        profileBefore.address.trim() &&
        profileBefore.address !== profileNow.address
      )
        warnings.push(`Đơn ${order.code} vẫn giao tới địa chỉ cũ: cần đổi thì chọn ở tab Giao hàng.`);
      // Đơn cũ đã xong (khách quay lại đặt tiếp) không chặn: mở khung lên đơn mới với món AI chọn.
      const canDraftOrder = !isOrderOpen(order?.status);

      const cart = result.cart ?? [];
      // Lần trước AI đã đọc cho chính đơn này chưa. Bấm nút khi giỏ trống: coi như đọc lần đầu, điền lại từ đầu.
      const readCart = isSameOrder && (isAuto || draft.cart.length) ? ai.cart : [];
      // Lễ tân đã tự chọn món trước khi AI đọc: tự chạy thì không chen vào.
      const isStaffCart = !isApplied && draft.cart.length > 0 && !readCart.length;
      // Tự chạy mà AI vẫn đọc ra như lần trước: thôi, để không điền lại phần nhân viên vừa xoá.
      const isNews = (next: unknown, before: unknown, isSameRecord: boolean) =>
        !isAuto || !isSameRecord || !same(next, before);
      if (
        (cart.length || (readCart.length && !result.ai_missed)) &&
        canDraftOrder &&
        !isStaffCart &&
        isNews(cart, ai.cart, isSameOrder)
      ) {
        if (order) setOrder(null);
        const merged = mergeCart(readCart, draft.cart, cart, isApplied);
        fill.cart = merged.before;
        fill.orderId = orderId;
        changes.cart = merged.value;
        if (readCart.length) changed.push(...merged.changes);
        else filled.push(`${merged.value.reduce((sum, item) => sum + item.qty, 0)} phần món trong giỏ`);
      } else if (!isAuto && cart.length && order && !canDraftOrder)
        warnings.push(
          `Khách gọi thêm ${cart.map((item) => `${item.qty} ${item.name}`).join(', ')}, nhưng đơn ${order.code} ${
            order.payment_status === 'paid' ? 'đã trả tiền' : 'không sửa được nữa'
          }. Bấm “Đơn mới” rồi “Tích hợp” để lên đơn riêng.`,
        );

      const wanted = result.order;
      const options = draft.orderOptions;
      const readOptions =
        isSameOrder && (isAuto || !same(options, EMPTY_ORDER_OPTIONS)) ? ai.order : EMPTY_ORDER_OPTIONS;
      if (wanted && canDraftOrder) {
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
          const merged = mergeOptions(readOptions, options, next, isApplied, !result.ai_missed);
          fill.order = merged.before;
          fill.orderId = orderId;
          changes.orderOptions = merged.value;
          if (!same(readOptions, EMPTY_ORDER_OPTIONS)) changed.push(...merged.changes);
          else if (wanted.fulfillment)
            filled.push(WAY_LABEL[wanted.fulfillment] + (wanted.time ? ` lúc ${wanted.time}` : ''));
        }
      }

      const asked = result.booking;
      const current = draft.booking;
      const readBooking =
        isSameBooking && (isAuto || !same(current, EMPTY_BOOKING)) ? ai.booking : EMPTY_BOOKING;
      if (asked && !booking) {
        const next: BookingDraft = {
          ...EMPTY_BOOKING,
          date: asked.date ?? '',
          time: asked.time ?? '',
          people: asked.people ?? readBooking.people,
          area: asked.area ?? '',
          note: asked.note ?? '',
        };
        if (isNews(next, ai.booking, isSameBooking)) {
          const merged = mergeBooking(readBooking, current, next, isApplied);
          fill.booking = merged.before;
          fill.bookingId = bookingId;
          changes.booking = merged.value;
          const isUpdate = !same(readBooking, EMPTY_BOOKING);
          if (isUpdate) changed.push(...merged.changes);
          else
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
          if (!isUpdate && !changes.cart && !draft.cart.length && (!isAuto || !draft.tab))
            changes.tab = 'book';
        }
      }

      saveFill(conversationId!, fill);
      if (Object.keys(changes).length) updateDraft(changes);

      // Đơn chưa trả tiền, bàn đang giữ: máy chủ đã sửa theo tin mới của khách (hoặc mới đọc ra, chờ bấm nút).
      const orderEdit = result.order_edit;
      const bookingEdit = result.booking_edit;
      if (orderEdit?.applied && orderEdit.record) {
        setOrder(orderEdit.record);
        if (orderEdit.locate) warnings.push(await updateShip(orderEdit.record, orderEdit.locate));
        if (orderEdit.record.payment_status === 'qr_sent')
          warnings.push('Bill đã đổi, bấm “Gửi lại cho khách”.');
      }
      if (bookingEdit?.applied && bookingEdit.record) setBooking(bookingEdit.record);
      const waiting = (result.contact_waiting ?? []).map(
        ({ field, value }) => `${PROFILE_LABEL.find(([name]) => name === field)?.[1]} thành ${value}`,
      );
      for (const [edit, what] of [
        [orderEdit, 'đơn'],
        [bookingEdit, 'bàn'],
      ] as const) {
        if (!edit) continue;
        if (edit.changes.length)
          (edit.applied ? changed : waiting).push(`${what} ${edit.code}: ${edit.changes.join(', ')}`);
        warnings.push(...edit.problems);
      }
      const notes = warnings.filter(Boolean).join(' ');
      if (!isApplied && (waiting.length || notes))
        return notify(
          [
            waiting.length &&
              `Khách muốn đổi ${waiting.join('; ')}. ${
                result.auto ? 'Nếu AI chưa tự đổi thì bấm' : 'Bấm'
              } “Tích hợp” để cập nhật.`,
            notes,
          ]
            .filter(Boolean)
            .join(' '),
          true,
        );
      if (isAuto && isApplied) {
        // Khách chốt: báo việc AI vừa tự làm và bước tiếp theo của nhân viên.
        const done = [...changed, ...(filled.length > 1 ? filled.slice(1) : [])];
        const nextSteps = [
          canDraftOrder && (changes.cart ?? draft.cart).length > 0 && 'lên đơn',
          asked && !booking && 'giữ bàn',
        ].filter(Boolean);
        if (!done.length && !nextSteps.length && !notes) return;
        return notify(
          [
            `Khách đã chốt, AI tự tích hợp${done.length ? `: ${done.join('; ')}` : ''}.`,
            nextSteps.length && `Kiểm tra lại rồi bấm ${nextSteps.join(', ')}.`,
            notes,
            result.ai_missed && 'AI đang bận nên chỉ đọc được phần dễ, kiểm tra lại từng ô.',
          ]
            .filter(Boolean)
            .join(' '),
          Boolean(notes) || result.ai_missed,
        );
      }
      if (changed.length)
        return notify(
          `Đã cập nhật theo khách: ${changed.join('; ')}. ${notes}${
            result.ai_missed ? ' AI đang bận nên chỉ đọc được phần dễ, kiểm tra lại từng ô.' : ''
          }`.trim(),
          Boolean(notes) || result.ai_missed,
        );
      if (!isAuto && notes) return notify(notes, true);
      if (!isAuto && result.ai_missed)
        notify(
          'AI đang bận nên chỉ điền được phần dễ đọc. Kiểm tra từng ô, hoặc bấm “Tích hợp” lại sau ít phút.',
          true,
        );
      else if (
        !isAuto &&
        filled.length === 1 &&
        (readCart.length || !same(readBooking, EMPTY_BOOKING) || editing || booking)
      )
        notify('Đã đọc lại đoạn chat: khách không đổi gì so với lần trước.');
      else if (!isAuto || filled.length > 1)
        notify(
          `${isAuto ? 'AI tự điền' : 'Đã tích hợp'}: ${filled.join(', ')}. ${
            result.auto ? 'Khách chốt thì AI tự lên đơn, giữ bàn.' : 'Kiểm tra lại rồi bấm lên đơn / giữ bàn.'
          }`,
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
