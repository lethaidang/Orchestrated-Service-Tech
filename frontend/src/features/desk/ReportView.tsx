import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { formatMoney, formatNumber } from '../../shared/lib/format';
import { bookingsQuery } from './BookingsView';
import { DayPicker, DeskHead, EmptyState, ErrorState, LoadingRows, StatStrip } from './DeskParts';
import { FULFILLMENT_LABEL, ordersQuery, type DeskOrder } from './OrdersView';
import { toDayString } from './sections';

/** Số liệu trong ngày, tính từ đơn và đặt bàn thật của quán. Không có số nào ước đoán. */
export function ReportView() {
  const [day, setDay] = useState(() => toDayString(new Date()));
  const orders = useQuery(ordersQuery(day));
  const bookings = useQuery(bookingsQuery(day));
  const isPending = orders.isPending || bookings.isPending;
  const failed = orders.isError ? orders : bookings.isError ? bookings : null;

  const valid = (orders.data ?? []).filter((o) => o.status !== 'cancelled');
  const paid = valid.filter((o) => o.payment_status === 'paid').reduce((sum, o) => sum + o.total, 0);
  const unpaid = valid.filter((o) => o.payment_status !== 'paid').reduce((sum, o) => sum + o.total, 0);
  const seats = (bookings.data ?? []).filter((b) => b.status !== 'cancelled' && b.status !== 'no_show');

  const dishes = new Map<string, { qty: number; amount: number }>();
  for (const order of valid)
    for (const item of order.items || []) {
      const name = item.name || 'Món';
      const row = dishes.get(name) ?? { qty: 0, amount: 0 };
      row.qty += Number(item.qty ?? 1);
      row.amount += Number(item.qty ?? 1) * Number(item.price ?? 0);
      dishes.set(name, row);
    }
  const topDishes = [...dishes.entries()].sort((a, b) => b[1].qty - a[1].qty).slice(0, 8);
  const maxQty = topDishes[0]?.[1].qty ?? 1;
  const byKind = (Object.keys(FULFILLMENT_LABEL) as DeskOrder['fulfillment'][]).map((kind) => {
    const rows = valid.filter((o) => o.fulfillment === kind);
    return { kind, count: rows.length, amount: rows.reduce((sum, o) => sum + o.total, 0) };
  });

  return (
    <section className="desk" aria-labelledby="desk-title">
      <DeskHead
        icon="bao-cao"
        title="Báo cáo trong ngày"
        sub="Tính từ đơn và lượt giữ bàn thật của quán, không có số ước đoán."
      >
        <DayPicker day={day} onChange={setDay} />
      </DeskHead>
      {isPending ? (
        <LoadingRows rows={3} />
      ) : failed ? (
        <ErrorState error={failed.error} onRetry={() => void failed.refetch()} />
      ) : !valid.length && !seats.length ? (
        <EmptyState icon="bao-cao" title="Ngày này chưa có đơn hay lượt giữ bàn nào">
          Số liệu tự lên khi quán có đơn hoặc khách giữ bàn.
        </EmptyState>
      ) : (
        <>
          <StatStrip
            items={[
              { label: 'Đã thu', value: formatMoney(paid), note: 'gồm phí ship', tone: 'ok' },
              { label: 'Chưa thu', value: formatMoney(unpaid), tone: 'warn' },
              { label: 'Đơn hàng', value: formatNumber(valid.length), note: 'đơn', tone: 'brand' },
              {
                label: 'Khách giữ bàn',
                value: formatNumber(seats.reduce((sum, b) => sum + b.party_size, 0)),
                note: `người, ${seats.length} lượt`,
                tone: 'leaf',
              },
            ]}
          />
          <div className="desk-report">
            <section aria-labelledby="top-dishes">
              <h2 id="top-dishes">Món bán nhiều</h2>
              {topDishes.length ? (
                <ol className="desk-bars">
                  {topDishes.map(([name, row]) => (
                    <li key={name}>
                      <span className="desk-bar-name">{name}</span>
                      <span className="desk-bar" style={{ inlineSize: `${(row.qty / maxQty) * 100}%` }} />
                      <span className="desk-bar-value">
                        {formatNumber(row.qty)} phần, {formatMoney(row.amount)}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="desk-sub">Chưa có món nào được gọi.</p>
              )}
            </section>
            <section aria-labelledby="by-kind">
              <h2 id="by-kind">Theo hình thức</h2>
              <table className="desk-table compact">
                <thead>
                  <tr>
                    <th scope="col">Hình thức</th>
                    <th scope="col" className="num">
                      Số đơn
                    </th>
                    <th scope="col" className="num">
                      Tổng tiền
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {byKind.map((row) => (
                    <tr key={row.kind}>
                      <td>{FULFILLMENT_LABEL[row.kind]}</td>
                      <td className="num">{formatNumber(row.count)}</td>
                      <td className="num">{formatMoney(row.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        </>
      )}
    </section>
  );
}
