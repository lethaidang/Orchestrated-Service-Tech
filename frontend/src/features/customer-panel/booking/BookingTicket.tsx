import type { ReactNode } from 'react';
import { api } from '../../../shared/api/client';
import { Icon, type IconName } from '../../../shared/ui/Icon';
import { BOOKING_STATUS } from '../../inbox/labels';
import type { Booking, BookingStatus } from '../../inbox/types';
import { ActionButton } from '../ActionButton';
import { deskLink, openDeskLink, toDayString } from '../../desk/sections';
import { usePanel } from '../PanelContext';
import { formatDayMonth, SHOP_TIME_ZONE, shopDate, shortWeekday } from './bookingTime';

/** Phiếu đặt bàn kiểu vé: mã đặt bàn to, chép được để gửi khách; giờ, ngày, số người; bàn, khách, ghi chú. */
export function BookingTicket({ booking, onCancelled }: { booking: Booking; onCancelled: () => void }) {
  const { setBooking } = usePanel();
  const day = shopDate(new Date(booking.booked_at));
  const formatArrival = (options: Intl.DateTimeFormatOptions) =>
    new Date(booking.booked_at).toLocaleString('vi-VN', { timeZone: SHOP_TIME_ZONE, ...options });
  const facts: [string, string][] = [
    ['Giờ đến', formatArrival({ hour: '2-digit', minute: '2-digit' })],
    ['Ngày', `${shortWeekday(day)}, ${formatDayMonth(day)}`],
    ['Số người', String(booking.party_size)],
  ];
  const table = [booking.table_code && `Bàn ${booking.table_code}`, booking.area].filter(Boolean).join(', ');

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
  const copyCode = async () => {
    if (!navigator.clipboard) throw new Error('Trình duyệt không cho chép, hãy bôi đen mã để chép.');
    await navigator.clipboard.writeText(booking.code);
  };

  return (
    <>
      <article className={`co-ticket ${booking.status}`} aria-label={`Phiếu đặt bàn ${booking.code}`}>
        <header className="co-ticket-head">
          <span className="co-ticket-state">
            {booking.status === 'booked' ? 'Đã giữ bàn' : BOOKING_STATUS[booking.status]}
          </span>
          <small>Mã đặt bàn</small>
          <div className="co-ticket-code-row">
            <b className="co-ticket-code">{booking.code}</b>
            <ActionButton
              className="co-ticket-copy"
              title="Chép mã để dán vào ô chat gửi khách"
              onAction={copyCode}
              successMessage={`Đã chép mã ${booking.code}. Dán vào ô chat để gửi khách.`}
            >
              Chép mã
            </ActionButton>
          </div>
        </header>
        <div className="co-ticket-facts">
          {facts.map(([label, value]) => (
            <div key={label}>
              <small>{label}</small>
              <b>{value}</b>
            </div>
          ))}
        </div>
        <div className="co-ticket-rows">
          {table && <Row icon="table" label="Bàn" value={table} />}
          {booking.guest_name && <Row icon="user" label="Khách" value={booking.guest_name} />}
          {booking.guest_phone && (
            <Row
              icon="phone"
              label="Điện thoại"
              value={<a href={`tel:${booking.guest_phone}`}>{booking.guest_phone}</a>}
            />
          )}
          {booking.notes && <Row icon="note" label="Yêu cầu" value={booking.notes} />}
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
        <a
          className="co-btn co-desk-link"
          href={deskLink('dat-ban', toDayString(new Date(booking.booked_at)), booking.code)}
          onClick={(event) => openDeskLink(event, event.currentTarget.getAttribute('href')!)}
        >
          Xem ở trang Đặt bàn
        </a>
        <button type="button" className="co-btn" onClick={() => setBooking(null)}>
          Đặt bàn khác
        </button>
      </div>
    </>
  );
}

function Row({ icon, label, value }: { icon: IconName; label: string; value: ReactNode }) {
  return (
    <div className="co-ticket-row">
      <span>
        <Icon name={icon} />
        {label}
      </span>
      <strong>{value}</strong>
    </div>
  );
}
