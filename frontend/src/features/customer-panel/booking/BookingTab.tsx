import { useState } from 'react';
import { usePanel } from '../PanelContext';
import { BookingForm, EMPTY_BOOKING, type BookingDraft } from './BookingForm';
import { BookingTicket } from './BookingTicket';

export function BookingTab() {
  const { booking, setBooking } = usePanel();
  // Đặt ở đây để "Đặt bàn khác" vẫn giữ ngày, giờ và số người vừa chọn.
  const [draft, setDraft] = useState<BookingDraft>(EMPTY_BOOKING);
  return (
    <div className="co-fnb">
      {booking ? (
        <BookingTicket
          booking={booking}
          onCancelled={() => {
            setBooking(null);
            setDraft(EMPTY_BOOKING);
          }}
        />
      ) : (
        <BookingForm draft={draft} onChange={setDraft} />
      )}
    </div>
  );
}
