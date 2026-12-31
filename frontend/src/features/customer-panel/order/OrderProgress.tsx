import type { ReactNode } from 'react';
import { formatMoney, formatShortDateTime } from '../../../shared/lib/format';
import { Icon } from '../../../shared/ui/Icon';
import { ORDER_STATUS, PAYMENT_STATUS, isOrderOpen } from '../../inbox/labels';
import type { Order } from '../../inbox/types';
import { ActionButton } from '../ActionButton';
import { deskLink, openDeskLink, toDayString } from '../../desk/sections';
import { usePanel } from '../PanelContext';
import { isShipInBill } from '../delivery/deliveryAddress';
import { isPaidAndOpen } from '../statusChips';
import { patchOrder } from './orderApi';
import { PaymentStep } from './PaymentStep';

const FULFILLMENT_TITLE: Record<string, string> = {
  delivery: 'Đơn giao tận nơi',
  takeaway: 'Đơn mang về',
  dine_in: 'Đơn ăn tại quán',
};

export function OrderProgress({ order }: { order: Order }) {
  const { setOrder, updateDraft } = usePanel();
  const isOpen = isOrderOpen(order.status);
  const isPaid = order.payment_status === 'paid';

  const clearOrder = () => {
    updateDraft({ cart: [] });
    setOrder(null);
  };
  const cancel = async () => {
    if (!window.confirm(`Huỷ đơn ${order.code}?`)) return false;
    await patchOrder(order.id, { status: 'cancelled' });
    clearOrder();
  };

  return (
    <>
      <div className="co-book-hero co-order-hero">
        <Icon name="dish" />
        <div>
          <strong>{FULFILLMENT_TITLE[order.fulfillment] ?? 'Đơn mang về'}</strong>
          <span>
            {isPaidAndOpen(order) ? 'Đã thanh toán' : ORDER_STATUS[order.status]} · {formatMoney(order.total)}
          </span>
        </div>
        <span className="co-book-table">{order.code}</span>
      </div>
      <Step number={1} title="Lên món" state="done" detail={order.code}>
        <ul className="co-fnb-items">
          {order.items.map((item, index) => (
            <li key={index}>
              <span>
                {item.qty} × {item.name}
                {item.note && ` (${item.note})`}
              </span>
              <b>{formatMoney(item.price * item.qty)}</b>
            </li>
          ))}
        </ul>
        {isShipInBill(order) && (
          <>
            <div className="co-fnb-row">
              <span>Tiền món</span>
              <strong>{formatMoney(order.subtotal)}</strong>
            </div>
            <div className="co-fnb-row">
              <span>Phí ship</span>
              <strong>{formatMoney(order.delivery_fee)}</strong>
            </div>
          </>
        )}
        <div className="co-fnb-row total">
          <span>{isShipInBill(order) ? 'Tổng cộng' : 'Tổng tiền món'}</span>
          <strong>{formatMoney(order.total)}</strong>
        </div>
        {order.wanted_at && (
          <div className="co-fnb-row">
            <span>Khách hẹn</span>
            <strong>{formatShortDateTime(order.wanted_at)}</strong>
          </div>
        )}
        {order.notes && <p className="co-order-note">Ghi chú: {order.notes}</p>}
      </Step>
      <Step
        number={2}
        title="Thanh toán"
        state={isPaid ? 'done' : isOpen ? 'now' : 'todo'}
        detail={PAYMENT_STATUS[order.payment_status]}
      >
        <PaymentStep order={order} />
      </Step>
      <div className="co-box-actions co-order-foot">
        {isOpen && (
          <ActionButton onAction={cancel} successMessage={`Đã huỷ đơn ${order.code}.`}>
            Huỷ đơn
          </ActionButton>
        )}
        <a
          className="co-btn co-desk-link"
          href={deskLink('don-hang', toDayString(new Date(order.created_at)), order.code)}
          onClick={(event) => openDeskLink(event, event.currentTarget.getAttribute('href')!)}
        >
          Xem ở trang Đơn hàng
        </a>
        <button
          type="button"
          className="co-btn"
          title="Lên thêm một đơn khác cho khách này"
          onClick={clearOrder}
        >
          Đơn mới
        </button>
      </div>
    </>
  );
}

interface StepProps {
  number: number;
  title: string;
  state: 'done' | 'now' | 'todo';
  detail: string;
  children: ReactNode;
}

function Step({ number, title, state, detail, children }: StepProps) {
  return (
    <div className={`co-step ${state}`}>
      <div className="co-step-head">
        <span className="co-step-dot">{state === 'done' ? '✓' : number}</span>
        <strong>
          {number}. {title}
        </strong>
        <small>{detail}</small>
      </div>
      <div className="co-step-body">{children}</div>
    </div>
  );
}
