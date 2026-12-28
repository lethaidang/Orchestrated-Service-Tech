import { usePanel } from '../PanelContext';
import { BookingForm } from './BookingForm';
import { BookingTicket } from './BookingTicket';
import { EMPTY_BOOKING } from './bookingDraft';

export function BookingTab() {
  const { booking, setBooking, draft, updateDraft } = usePanel();
  // Bản nháp nằm trong panel (lưu trên máy): "Đặt bàn khác" vẫn giữ ngày, giờ, số người vừa chọn,
  // và "✦ Tích hợp" điền sẵn được từ đoạn chat.
  return (
    <div className="co-fnb">
      {booking ? (
        <BookingTicket
          booking={booking}
          onCancelled={() => {
            setBooking(null);
            updateDraft({ booking: EMPTY_BOOKING });
          }}
        />
      ) : (
        <BookingForm draft={draft.booking} onChange={(next) => updateDraft({ booking: next })} />
      )}
    </div>
  );
}
