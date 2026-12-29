import { useEffect, useEffectEvent } from 'react';
import { errorMessage } from '../../../shared/lib/errors';
import { formatMoney } from '../../../shared/lib/format';
import type { Notify } from '../../../shared/ui/notice';
import { isOrderOpen } from '../../inbox/labels';
import type { Order } from '../../inbox/types';
import type { PanelDraftState } from '../usePanelDraft';
import { locateAddress, type DeliveryQuote } from './mapApi';

/** Chờ AI / nhân viên ghi xong địa chỉ rồi mới tìm, không tìm theo từng chữ đang gõ. */
const WAIT_MS = 1200;
const MIN_LENGTH = 6;

interface AutoLocateOptions extends PanelDraftState {
  address: string;
  order: Order | null;
  isOrderLoaded: boolean;
  notify: Notify;
}

/**
 * Khách nói địa chỉ (AI lưu vào tab Khách) hoặc nhân viên sửa địa chỉ ở tab Khách: tự tìm trên bản đồ và chọn
 * vị trí khớp nhất cho tab Giao hàng, như nhân viên tự dán rồi bấm gợi ý. Không khớp thì để trống để nhân viên sửa.
 * Đơn đang làm thì không tự đổi địa chỉ của đơn: nhân viên bấm "Đổi" ở tab Giao hàng.
 */
export function useAutoLocate({
  address,
  order,
  isOrderLoaded,
  draft,
  updateDraft,
  notify,
}: AutoLocateOptions) {
  const text = address.trim();
  const shouldLocate = (wanted: string) =>
    wanted === text && wanted !== draft.located && isOrderLoaded && !isOrderOpen(order?.status);

  // Đọc trạng thái mới nhất lúc tìm xong: trong lúc chờ bản đồ, địa chỉ có thể đã đổi hoặc nhân viên đã chọn tay.
  const finish = useEffectEvent((wanted: string, quote: DeliveryQuote | null) => {
    if (!shouldLocate(wanted)) return;
    updateDraft({ located: wanted, delivery: quote });
    if (!quote) notify('Địa chỉ khách không khớp vị trí nào trên bản đồ. Sửa ở tab Giao hàng.', true);
    else
      notify(
        `Đã tìm thấy vị trí địa chỉ khách: ${quote.km == null ? '?' : quote.km.toLocaleString('vi-VN')} km, ` +
          (quote.fee == null ? 'ngoài vùng giao.' : `phí ship ${formatMoney(quote.fee)}.`),
      );
  });
  const locate = useEffectEvent(async (wanted: string) => {
    if (!shouldLocate(wanted)) return;
    try {
      finish(wanted, await locateAddress(wanted));
    } catch (error) {
      notify(`Chưa tự tìm được vị trí địa chỉ khách: ${errorMessage(error)}. Chọn ở tab Giao hàng.`, true);
    }
  });

  useEffect(() => {
    if (text.length < MIN_LENGTH) return;
    const timer = setTimeout(() => locate(text), WAIT_MS);
    return () => clearTimeout(timer);
  }, [text, isOrderLoaded]);
}
