import { useEffect, useEffectEvent } from 'react';
import { errorMessage } from '../../../shared/lib/errors';
import { formatMoney } from '../../../shared/lib/format';
import type { Notify } from '../../../shared/ui/notice';
import { isOrderOpen } from '../../inbox/labels';
import type { Order } from '../../inbox/types';
import { patchOrder } from '../order/orderApi';
import type { PanelDraftState } from '../usePanelDraft';
import { isShipInBill } from './deliveryAddress';
import { locateAddress, type DeliveryQuote } from './mapApi';

/** Nhân viên đang sửa địa chỉ ở tab Khách: chờ gõ xong mới tìm, không tìm theo từng chữ. */
const WAIT_MS = 1200;
const MIN_LENGTH = 6;

interface AutoLocateOptions extends PanelDraftState {
  address: string;
  order: Order | null;
  setOrder: (order: Order) => void;
  notify: Notify;
}

/**
 * Khách thanh toán đơn giao tận nơi xong: lấy địa chỉ khách (tab Khách, AI lưu khi khách nói), tự tìm trên bản đồ,
 * chọn vị trí khớp nhất rồi gắn vào đơn như nhân viên tự dán và bấm gợi ý. Nhân viên đã chọn vị trí cho đúng địa chỉ đó
 * ở tab Giao hàng thì gắn luôn vị trí đó. Không khớp thì để trống ở tab Giao hàng để nhân viên sửa.
 * Chưa lên đơn mà khách muốn giao tận nơi: tìm sẵn vị trí để tab Giao hàng có km, phí ship; chưa gắn vào đơn nào.
 * Lên món không dính tới địa chỉ.
 */
export function useAutoLocate({ address, order, setOrder, draft, updateDraft, notify }: AutoLocateOptions) {
  const text = address.trim();
  const waiting =
    order?.fulfillment === 'delivery' &&
    order.payment_status === 'paid' &&
    isOrderOpen(order.status) &&
    !order.address
      ? order
      : null;
  const isDrafting = !isOrderOpen(order?.status) && draft.orderOptions.way === 'delivery';
  const shouldLocate = (wanted: string) =>
    (waiting !== null || isDrafting) && wanted === text && wanted !== draft.located;

  const attach = async (target: Order, quote: DeliveryQuote) => {
    setOrder(
      await patchOrder(target.id, {
        address: quote.address,
        delivery_km: quote.km,
        ...(quote.fee != null && { delivery_fee: quote.fee }),
      }),
    );
    // Khách đã trả ship theo bill (lúc tạo bill chưa rõ vị trí): báo phần lệch để nhân viên xử lý.
    const charged = Number(target.delivery_fee);
    if (isShipInBill(target) && quote.fee != null && quote.fee !== charged)
      return notify(
        `Đã gắn địa chỉ. Khách trả ship ${formatMoney(charged)}, bản đồ tính ${formatMoney(quote.fee)}: ` +
          `${quote.fee > charged ? 'thiếu' : 'dư'} ${formatMoney(Math.abs(quote.fee - charged))}.`,
        true,
      );
    notify(
      `Đã chuyển địa chỉ khách sang Giao hàng: ${quote.km == null ? '?' : quote.km.toLocaleString('vi-VN')} km, ` +
        (quote.fee == null ? 'ngoài vùng giao.' : `phí ship ${formatMoney(quote.fee)}.`),
    );
  };
  // Đọc trạng thái mới nhất lúc bản đồ trả về: trong lúc chờ, địa chỉ có thể đã đổi hoặc nhân viên đã chọn tay.
  const finish = useEffectEvent(async (wanted: string, quote: DeliveryQuote | null) => {
    if (!shouldLocate(wanted)) return;
    updateDraft({ located: wanted, delivery: quote });
    if (quote && waiting) await attach(waiting, quote);
    else if (quote)
      notify(
        `AI tự điền Giao hàng: ${quote.km == null ? '?' : quote.km.toLocaleString('vi-VN')} km, ` +
          (quote.fee == null ? 'ngoài vùng giao.' : `phí ship ${formatMoney(quote.fee)}.`),
      );
    else notify('Địa chỉ khách không khớp vị trí nào trên bản đồ. Sửa ở tab Giao hàng.', true);
  });
  const locate = useEffectEvent(async (wanted: string) => {
    if (wanted !== text) return;
    try {
      // Đã có vị trí cho đúng địa chỉ này (nhân viên chọn, hoặc tìm sẵn lúc chưa lên đơn): gắn luôn vào đơn, không tìm lại.
      if (waiting && draft.delivery && (draft.delivery.address === wanted || draft.located === wanted))
        return await attach(waiting, draft.delivery);
      if (!shouldLocate(wanted)) return; // đã tìm mà không khớp: chờ nhân viên sửa
      await finish(wanted, await locateAddress(wanted));
    } catch (error) {
      if (!waiting) return; // chưa có đơn: khách thanh toán xong sẽ tìm lại
      if (shouldLocate(wanted)) updateDraft({ located: wanted, delivery: null }); // bản đồ lỗi: hiện ô chọn tay, không treo "đang tìm"
      notify(
        `Chưa tự chuyển được địa chỉ sang Giao hàng: ${errorMessage(error)}. Chọn ở tab Giao hàng.`,
        true,
      );
    }
  });

  const waitingId = waiting?.id ?? (isDrafting ? 'draft' : '');
  useEffect(() => {
    if (!waitingId || text.length < MIN_LENGTH) return;
    const timer = setTimeout(() => locate(text), WAIT_MS);
    return () => clearTimeout(timer);
  }, [text, waitingId]);
}
