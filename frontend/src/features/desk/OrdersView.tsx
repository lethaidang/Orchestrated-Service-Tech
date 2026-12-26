import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';
import { formatClockTime, formatMoney } from '../../shared/lib/format';
import { ORDER_STATUS, PAYMENT_STATUS } from '../inbox/labels';
import type { OrderStatus, PaymentStatus } from '../inbox/types';
import { DayPicker, DeskHead, EmptyState, ErrorState, Filter, itemsLine, LoadingRows } from './DeskParts';
import { dayRange, toDayString } from './sections';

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
  created_at: string;
}

export const FULFILLMENT_LABEL: Record<DeskOrder['fulfillment'], string> = {
  takeaway: 'Mang về',
  delivery: 'Giao hàng',
  dine_in: 'Tại quán',
};

type View = 'all' | 'open' | 'unpaid' | 'done';
const isOpen = (o: DeskOrder) => o.status !== 'completed' && o.status !== 'cancelled';

export const ordersQuery = (day: string) => ({
  queryKey: ['desk', 'orders', day],
  queryFn: () => {
    const { from, to } = dayRange(day);
    return api<DeskOrder[]>(
      `/api/v1/inbox/orders?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    );
  },
});

export function OrdersView({ onOpenChat }: { onOpenChat: (conversationId: string) => void }) {
  const [day, setDay] = useState(() => toDayString(new Date()));
  const [view, setView] = useState<View>('open');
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
      <DeskHead title="Đơn hàng">
        <DayPicker day={day} onChange={setDay} />
      </DeskHead>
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
          { value: 'done', label: 'Đã xong / huỷ', count: list.filter((o) => !isOpen(o)).length },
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
        <EmptyState title={list.length ? 'Không có đơn nào ở mục này' : 'Ngày này chưa có đơn'}>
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
                <tr key={order.id} className={order.status === 'cancelled' ? 'is-off' : undefined}>
                  <td className="mono">{order.code}</td>
                  <td className="num">{formatClockTime(order.created_at)}</td>
                  <td>
                    <strong>{order.guest_name || 'Khách chưa có tên'}</strong>
                    {order.guest_phone && <small>{order.guest_phone}</small>}
                  </td>
                  <td className="desk-items">{itemsLine(order.items)}</td>
                  <td>
                    <span className={`desk-tag ${order.fulfillment}`}>
                      {FULFILLMENT_LABEL[order.fulfillment]}
                    </span>
                  </td>
                  <td className="num">{formatMoney(order.total)}</td>
                  <td>
                    <span className={`desk-pay ${order.payment_status}`}>
                      {PAYMENT_STATUS[order.payment_status]}
                    </span>
                  </td>
                  <td>
                    <select
                      className="desk-select"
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
                        className="desk-button ghost"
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
