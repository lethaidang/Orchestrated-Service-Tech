import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';
import { formatClockTime, formatMoney } from '../../shared/lib/format';
import { ORDER_STATUS, PAYMENT_STATUS } from '../inbox/labels';
import type { OrderStatus, PaymentStatus } from '../inbox/types';
import {
  Avatar,
  DayPicker,
  DeskHead,
  EmptyState,
  ErrorState,
  Filter,
  itemsLine,
  LoadingRows,
  StatStrip,
} from './DeskParts';
import { dayRange, deskFocusFromUrl } from './sections';

export interface DeskOrder {
  id: string;
  conversation_id: string | null;
  code: string;
  fulfillment: 'takeaway' | 'delivery' | 'dine_in';
  status: OrderStatus;
  items: { name?: string; qty?: number; price?: number }[];
  total: number;
  guest_name: string | null;
  guest_phone: string | null;
  address: string | null;
  payment_status: PaymentStatus;
  transfer_claimed_at?: string | null;
  shipper_name?: string | null;
  created_at: string;
}

export const FULFILLMENT_LABEL: Record<DeskOrder['fulfillment'], string> = {
  takeaway: 'Mang về',
  delivery: 'Giao hàng',
  dine_in: 'Tại quán',
};

type View = 'all' | 'open' | 'unpaid' | 'done';
const sumOf = (rows: DeskOrder[]) => rows.reduce((sum, o) => sum + Number(o.total || 0), 0);
// Đã thu tiền là xong việc với quầy: đơn rời mục "Đang xử lý" dù trạng thái chưa ai đổi.
const isOpen = (o: DeskOrder) =>
  o.status !== 'completed' && o.status !== 'cancelled' && o.payment_status !== 'paid';

export const ordersQuery = (day: string) => ({
  queryKey: ['desk', 'orders', day],
  queryFn: () => {
    const { from, to } = dayRange(day);
    return api<DeskOrder[]>(
      `/api/v1/inbox/orders?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    );
  },
});

// Vào từ link panel chat: cuộn tới dòng của mã đó và tô sáng.
const scrollToFocus = (row: HTMLElement | null) => row?.scrollIntoView({ block: 'center' });

export function OrdersView({ onOpenChat }: { onOpenChat: (conversationId: string) => void }) {
  const [focus] = useState(() => deskFocusFromUrl());
  const [day, setDay] = useState(focus.day);
  const [view, setView] = useState<View>(focus.code ? 'all' : 'open');
  const [notice, setNotice] = useState('');
  const orders = useQuery(ordersQuery(day));
  const list = orders.data ?? [];
  const shown = list.filter((o) =>
    view === 'open'
      ? isOpen(o)
      : view === 'unpaid'
        ? o.status !== 'cancelled' && o.payment_status !== 'paid'
        : view === 'done'
          ? !isOpen(o)
          : true,
  );

  const change = async (order: DeskOrder, run: () => Promise<unknown>, done: string) => {
    setNotice('');
    try {
      await run();
      setNotice(done);
      await orders.refetch();
    } catch (error) {
      setNotice(`Đơn ${order.code}: ${errorMessage(error)}`);
    }
  };

  return (
    <section className="desk" aria-labelledby="desk-title">
      <DeskHead
        icon="don-hang"
        title="Đơn hàng"
        count={list.filter(isOpen).length}
        countLabel="Đơn đang xử lý"
        sub="Đơn khách chốt qua chat, xem theo ngày và cập nhật ngay tại bảng."
      >
        <DayPicker day={day} onChange={setDay} />
      </DeskHead>
      {orders.isSuccess && (
        <StatStrip
          items={[
            { label: 'Đang xử lý', value: list.filter(isOpen).length, note: 'đơn', tone: 'brand' },
            {
              label: 'Đã thu',
              value: formatMoney(
                sumOf(list.filter((o) => o.status !== 'cancelled' && o.payment_status === 'paid')),
              ),
              tone: 'ok',
            },
            {
              label: 'Chưa thu',
              value: formatMoney(
                sumOf(list.filter((o) => o.status !== 'cancelled' && o.payment_status !== 'paid')),
              ),
              tone: 'warn',
            },
            {
              label: 'Giao hàng',
              value: list.filter((o) => o.status !== 'cancelled' && o.fulfillment === 'delivery').length,
              note: 'đơn',
              tone: 'leaf',
            },
          ]}
        />
      )}
      <Filter
        label="Lọc đơn"
        value={view}
        onChange={setView}
        options={[
          { value: 'open', label: 'Đang xử lý', count: list.filter(isOpen).length },
          {
            value: 'unpaid',
            label: 'Chưa thu tiền',
            count: list.filter((o) => o.status !== 'cancelled' && o.payment_status !== 'paid').length,
          },
          { value: 'done', label: 'Đã thu / xong / huỷ', count: list.filter((o) => !isOpen(o)).length },
          { value: 'all', label: 'Tất cả', count: list.length },
        ]}
      />
      <p className="desk-notice" role="status" hidden={!notice}>
        {notice}
      </p>
      {orders.isPending ? (
        <LoadingRows />
      ) : orders.isError ? (
        <ErrorState error={orders.error} onRetry={() => void orders.refetch()} />
      ) : !shown.length ? (
        <EmptyState
          icon="don-hang"
          title={list.length ? 'Không có đơn nào ở mục này' : 'Ngày này chưa có đơn'}
        >
          Đơn khách chốt qua chat (AI hoặc nhân viên lên đơn) sẽ hiện ở đây.
        </EmptyState>
      ) : (
        <div className="desk-table-wrap">
          <table className="desk-table">
            <thead>
              <tr>
                <th scope="col">Mã đơn</th>
                <th scope="col">Giờ</th>
                <th scope="col">Khách</th>
                <th scope="col">Món</th>
                <th scope="col">Hình thức</th>
                <th scope="col" className="num">
                  Tiền món
                </th>
                <th scope="col">Thanh toán</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">
                  <span className="sr-only">Việc khác</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((order) => (
                <tr
                  key={order.id}
                  ref={order.code === focus.code ? scrollToFocus : undefined}
                  className={
                    [
                      order.status === 'cancelled' ? 'is-off' : isOpen(order) ? '' : 'is-done',
                      order.code === focus.code && 'is-focus',
                    ]
                      .filter(Boolean)
                      .join(' ') || undefined
                  }
                >
                  <td className="mono">{order.code}</td>
                  <td className="num">{formatClockTime(order.created_at)}</td>
                  <td>
                    <div className="desk-guest">
                      <Avatar name={order.guest_name} />
                      <div>
                        <strong>{order.guest_name || 'Khách chưa có tên'}</strong>
                        {order.guest_phone && <small>{order.guest_phone}</small>}
                      </div>
                    </div>
                  </td>
                  <td className="desk-items">{itemsLine(order.items)}</td>
                  <td>
                    <span className={`desk-tag ${order.fulfillment}`}>
                      {FULFILLMENT_LABEL[order.fulfillment]}
                    </span>
                    {order.shipper_name && (
                      <small className="desk-shipper">Shipper {order.shipper_name}</small>
                    )}
                  </td>
                  <td className="num">{formatMoney(order.total)}</td>
                  <td>
                    <span className={`desk-pay ${order.payment_status}`}>
                      {PAYMENT_STATUS[order.payment_status]}
                    </span>
                    {order.payment_status !== 'paid' && order.transfer_claimed_at && (
                      <small className="desk-claim">Khách báo đã CK</small>
                    )}
                  </td>
                  <td>
                    <select
                      className="desk-select desk-status"
                      data-status={order.status}
                      aria-label={`Trạng thái đơn ${order.code}`}
                      value={order.status}
                      onChange={(event) =>
                        void change(
                          order,
                          () =>
                            api(`/api/v1/inbox/orders/${order.id}`, {
                              method: 'PATCH',
                              json: { status: event.target.value },
                            }),
                          `Đơn ${order.code}: ${ORDER_STATUS[event.target.value as OrderStatus]}.`,
                        )
                      }
                    >
                      {(Object.keys(ORDER_STATUS) as OrderStatus[]).map((status) => (
                        <option key={status} value={status}>
                          {ORDER_STATUS[status]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="desk-actions">
                    {order.payment_status !== 'paid' && order.status !== 'cancelled' && (
                      <button
                        type="button"
                        className={order.transfer_claimed_at ? 'desk-button' : 'desk-button ghost'}
                        onClick={() =>
                          void change(
                            order,
                            () => api(`/api/v1/inbox/orders/${order.id}/paid`, { method: 'POST' }),
                            `Đơn ${order.code}: đã thu tiền.`,
                          )
                        }
                      >
                        Đã thu tiền
                      </button>
                    )}
                    {order.conversation_id && (
                      <button
                        type="button"
                        className="desk-button ghost"
                        onClick={() => onOpenChat(order.conversation_id!)}
                      >
                        Mở chat
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
