import { api } from '../../../shared/api/client';
import { Icon, type IconName } from '../../../shared/ui/Icon';
import { BOOKING_STATUS } from '../../inbox/labels';
import type { Booking, BookingStatus } from '../../inbox/types';
import { ActionButton } from '../ActionButton';
import { usePanel } from '../PanelContext';
import { SHOP_TIME_ZONE } from './bookingTime';

export function BookingTicket({ booking, onCancelled }: { booking: Booking; onCancelled: () => void }) {
  const { setBooking } = usePanel();
  const formatArrival = (options: Intl.DateTimeFormatOptions) =>
    new Date(booking.booked_at).toLocaleString('vi-VN', { timeZone: SHOP_TIME_ZONE, ...options });
  const rows: [IconName, string, string | null][] = [
    ['clock', 'Giờ đến', formatArrival({ hour: '2-digit', minute: '2-digit' })],
    [
      'calendar',
      'Ngày',
      formatArrival({ weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }),
    ],
    ['users', 'Số người', `${booking.party_size} người`],
    ['table', 'Bàn', [booking.table_code, booking.area].filter(Boolean).join(' · ')],
    ['user', 'Khách', booking.guest_name],
    ['phone', 'Điện thoại', booking.guest_phone],
    ['note', 'Ghi chú', booking.notes ?? null],
  ];

  const updateStatus = (status: BookingStatus) =>
    api<Booking>(`/api/v1/inbox/bookings/${encodeURIComponent(booking.id)}`, {
      method: 'PATCH',
      json: { status },
    });
  const markArrived = async () => setBooking(await updateStatus('seated'));
  const cancel = async () => {
    if (!window.confirm(`Khách huỷ đặt bàn ${booking.code}?`)) return false;
    await updateStatus('cancelled');
    onCancelled();
  };

  return (
    <>
      <article className={`co-ticket ${booking.status}`}>
        <div className="co-ticket-top">
          <span className="co-ticket-mark">✓</span>
          <strong>
            {booking.status === 'booked' ? 'Đặt bàn thành công' : BOOKING_STATUS[booking.status]}
          </strong>
          <span className="co-ticket-code">{booking.code}</span>
        </div>
        <div className="co-ticket-rows">
          {rows.map(
            ([icon, label, value]) =>
              value && (
                <div key={label} className="co-ticket-row">
                  <span>
                    <Icon name={icon} />
                    {label}
                  </span>
                  <strong>{value}</strong>
                </div>
              ),
          )}
        </div>
      </article>
      <div className="co-box-actions co-ticket-acts">
        {booking.status === 'booked' && (
          <>
            <ActionButton className="primary" onAction={markArrived} successMessage="Đã ghi nhận khách đến.">
              Khách đã đến
            </ActionButton>
            <ActionButton className="co-cancel" onAction={cancel} successMessage="Đã huỷ đặt bàn.">
              Khách huỷ
            </ActionButton>
          </>
        )}
        <button type="button" className="co-btn" onClick={() => setBooking(null)}>
          Đặt bàn khác
        </button>
      </div>
    </>
  );
}
