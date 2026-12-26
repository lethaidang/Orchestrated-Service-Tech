import { useRef, useState } from 'react';
import { api, ApiError } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';
import type { Notify } from '../../shared/ui/notice';
import { isOrderOpen } from '../inbox/labels';
import { conversationPath } from '../inbox/queries';
import type { Order } from '../inbox/types';
import type { GuestProfileState } from './useGuestProfile';
import type { CartItem, PanelDraftState } from './usePanelDraft';

const MIN_SPIN_MS = 900;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface AnalyzeOptions extends PanelDraftState {
  conversationId: string | null;
  order: Order | null;
  setOrder: (order: Order | null) => void;
  profile: GuestProfileState;
  notify: Notify;
}

/** Nút "✦ Tích hợp": AI đọc đoạn chat, điền thông tin khách và chọn sẵn món. Không tự lên đơn hay gửi gì cho khách. */
export function useAnalyze(options: AnalyzeOptions) {
  const { conversationId, order, setOrder, draft, updateDraft, profile, notify } = options;
  const [isSpinning, setIsSpinning] = useState(false);
  const aiCart = useRef('');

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
      const { cart = [] } = await api<{ cart?: CartItem[] }>(`${conversationPath(conversationId!)}/analyze`, {
        method: 'POST',
      });
      await profile.loadIntegrated();
      // Chỉ điền khi giỏ trống hoặc vẫn y như AI chọn lần trước, để không đè món nhân viên đã chọn.
      const isStaffCart = draft.cart.length > 0 && JSON.stringify(draft.cart) !== aiCart.current;
      // Đơn cũ đã xong (khách quay lại đặt tiếp) không chặn: mở khung lên đơn mới với món AI chọn.
      if (!cart.length || isOrderOpen(order?.status) || isStaffCart)
        return notify('Đã tích hợp: thông tin khách đã được cập nhật.');
      if (order) setOrder(null);
      aiCart.current = JSON.stringify(cart);
      updateDraft({ cart });
      const portions = cart.reduce((sum, item) => sum + item.qty, 0);
      notify(
        `Đã tích hợp: thông tin khách và ${portions} phần món trong giỏ. Kiểm tra lại ở tab Món rồi lên đơn.`,
      );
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
