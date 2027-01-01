import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';
import { formatClockTime } from '../../shared/lib/format';
import { BOOKING_STATUS } from '../inbox/labels';
import type { BookingStatus } from '../inbox/types';
import { Avatar, DayPicker, DeskHead, EmptyState, ErrorState, LoadingRows, StatStrip } from './DeskParts';
import { dayRange, deskFocusFromUrl } from './sections';

export interface DeskBooking {
  id: string;
  conversation_id: string | null;
  code: string;
  guest_name: string | null;
  guest_phone: string | null;
  party_size: number;
  booked_at: string;
  status: BookingStatus;
  notes: string | null;
  table_code: string | null;
  table_area: string | null;
  area: string | null;
}

export const bookingsQuery = (day: string) => ({
  queryKey: ['desk', 'bookings', day],
  queryFn: () => {
    const { from, to } = dayRange(day);
    return api<DeskBooking[]>(
      `/api/v1/inbox/bookings?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    );
  },
});

/** Buổi theo giờ đến, như cách quán chia ca. */
function periodOf(iso: string) {
  const hour = new Date(iso).getHours();
  return hour < 11 ? 'Sáng' : hour < 14 ? 'Trưa' : hour < 17 ? 'Chiều' : 'Tối';
}

// Vào từ link panel chat: cuộn tới lượt đặt bàn của mã đó và tô sáng.
const scrollToFocus = (row: HTMLElement | null) => row?.scrollIntoView({ block: 'center' });

export function BookingsView({ onOpenChat }: { onOpenChat: (conversationId: string) => void }) {
  const [focus] = useState(() => deskFocusFromUrl());
  const [day, setDay] = useState(focus.day);
  const [notice, setNotice] = useState('');
  const bookings = useQuery(bookingsQuery(day));
  const list = bookings.data ?? [];
  const active = list.filter((b) => b.status !== 'cancelled' && b.status !== 'no_show');
  const guests = active.reduce((sum, b) => sum + b.party_size, 0);
  const periods = ['Sáng', 'Trưa', 'Chiều', 'Tối']
    .map((name) => ({ name, rows: list.filter((b) => periodOf(b.booked_at) === name) }))
    .filter((period) => period.rows.length);

  const setStatus = async (booking: DeskBooking, status: BookingStatus) => {
    setNotice('');
    try {
      await api(`/api/v1/inbox/bookings/${booking.id}`, { method: 'PATCH', json: { status } });
      setNotice(`${booking.code}: ${BOOKING_STATUS[status]}.`);
      await bookings.refetch();
    } catch (error) {
      setNotice(`${booking.code}: ${errorMessage(error)}`);
    }
  };

  return (
    <section className="desk" aria-labelledby="desk-title">
      <DeskHead
        icon="dat-ban"
        title="Đặt bàn"
        count={active.length}
        countLabel="Lượt giữ bàn"
        sub="Lượt giữ bàn theo giờ đến, chia theo buổi như cách quán chia ca."
      >
        <DayPicker day={day} onChange={setDay} />
      </DeskHead>
      {bookings.isSuccess && (
        <StatStrip
          items={[
            { label: 'Lượt giữ bàn', value: active.length, tone: 'brand' },
            { label: 'Khách dự kiến', value: guests, note: 'người', tone: 'leaf' },
            {
              label: 'Đã đến',
              value: list.filter((b) => b.status === 'seated').length,
              note: 'lượt',
              tone: 'ok',
            },
            {
              label: 'Huỷ hoặc không đến',
              value: list.filter((b) => b.status === 'cancelled' || b.status === 'no_show').length,
              note: 'lượt',
              tone: 'muted',
            },
          ]}
        />
      )}
      <p className="desk-notice" role="status" hidden={!notice}>
        {notice}
      </p>
      {bookings.isPending ? (
        <LoadingRows />
      ) : bookings.isError ? (
        <ErrorState error={bookings.error} onRetry={() => void bookings.refetch()} />
      ) : !list.length ? (
        <EmptyState icon="dat-ban" title="Ngày này chưa có ai giữ bàn">
          Lượt giữ bàn từ chat (AI hoặc nhân viên trong tab Đặt bàn) sẽ hiện ở đây theo giờ đến.
        </EmptyState>
      ) : (
        <div className="desk-book">
          {periods.map((period) => (
            <section key={period.name} className="desk-period" aria-label={`Buổi ${period.name}`}>
              <h2>
                {period.name}
                <span className="desk-h2-count">{period.rows.length} lượt</span>
              </h2>
              <ol className="desk-slots">
                {period.rows.map((booking) => (
                  <li
                    key={booking.id}
                    ref={booking.code === focus.code ? scrollToFocus : undefined}
                    className={`desk-slot ${booking.status}${booking.code === focus.code ? ' is-focus' : ''}`}
                    aria-label={`${formatClockTime(booking.booked_at)}, ${booking.guest_name || 'khách'}`}
                  >
                    <time className="desk-slot-time" dateTime={booking.booked_at}>
                      {formatClockTime(booking.booked_at)}
                    </time>
                    <Avatar name={booking.guest_name} />
                    <div className="desk-slot-main">
                      <div className="desk-slot-name">
                        <strong>{booking.guest_name || 'Khách chưa có tên'}</strong>
                        {booking.status !== 'booked' && (
                          <span className={`desk-state ${booking.status}`}>
                            {BOOKING_STATUS[booking.status]}
                          </span>
                        )}
                      </div>
                      <span>
                        {booking.party_size} người
                        {booking.table_code ? `, bàn ${booking.table_code}` : ''}
                        {booking.table_area || booking.area ? ` (${booking.table_area || booking.area})` : ''}
                      </span>
                      {booking.guest_phone && <small>{booking.guest_phone}</small>}
                      {booking.notes && <small className="desk-note">{booking.notes}</small>}
                    </div>
                    <div className="desk-slot-side">
                      <select
                        className="desk-select desk-status"
                        data-status={booking.status}
                        aria-label={`Trạng thái ${booking.code}`}
                        value={booking.status}
                        onChange={(event) => void setStatus(booking, event.target.value as BookingStatus)}
                      >
                        {(Object.keys(BOOKING_STATUS) as BookingStatus[]).map((status) => (
                          <option key={status} value={status}>
                            {BOOKING_STATUS[status]}
                          </option>
                        ))}
                      </select>
                      {booking.conversation_id && (
                        <button
                          type="button"
                          className="desk-button ghost"
                          onClick={() => onOpenChat(booking.conversation_id!)}
                        >
                          Mở chat
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
