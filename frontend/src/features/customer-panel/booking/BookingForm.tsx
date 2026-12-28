import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { api } from '../../../shared/api/client';
import { Icon } from '../../../shared/ui/Icon';
import { conversationPath } from '../../inbox/queries';
import type { Booking } from '../../inbox/types';
import { ActionButton } from '../ActionButton';
import { usePanel } from '../PanelContext';
import type { BookingDraft, FreeTable } from './bookingDraft';
import {
  addDays,
  bookingSlots,
  formatDayMonth,
  groupByPeriod,
  resolveSlot,
  shopDate,
  weekdayOf,
} from './bookingTime';

const MAX_PEOPLE = 50;
const QUICK_PEOPLE = [2, 4, 6, 8];
const DAYS_SHOWN = 6;
// Yêu cầu hay gặp khi đặt bàn: bấm để thêm / bỏ vào ghi chú.
const REQUESTS = ['Ghế em bé', 'Sinh nhật', 'Kỷ niệm', 'Ngồi ngoài trời', 'Phòng riêng', 'Gần cửa sổ'];

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();
const shortWeekday = (date: string) => {
  const day = new Date(`${date}T12:00:00+07:00`).getUTCDay();
  return day === 0 ? 'CN' : `T${day + 1}`;
};
const noteParts = (note: string) =>
  note
    .split(/\s*,\s*/)
    .map((part) => part.trim())
    .filter(Boolean);

interface BookingFormProps {
  draft: BookingDraft;
  onChange: (draft: BookingDraft) => void;
}

/** Giữ bàn: ngày → giờ → số người → yêu cầu; xem bàn trống trên sơ đồ, chọn bàn (hoặc để quán xếp) rồi giữ. */
export function BookingForm({ draft, onChange }: BookingFormProps) {
  const { conversationId, profile, setBooking, updateDraft } = usePanel();
  const { data: shop } = useQuery({
    queryKey: ['shop'],
    queryFn: () => api<{ open_time?: string; close_time?: string }>('/api/v1/inbox/shop'),
  });
  const now = new Date();
  const today = shopDate(now);
  const date = draft.date >= today ? draft.date : today;
  const slots = bookingSlots(date, shop?.open_time || '07:00', shop?.close_time || '22:00', now);
  const time = resolveSlot(slots, draft.time);
  const periods = groupByPeriod(slots);
  const { people, freeTables } = draft;
  const [openPeriod, setOpenPeriod] = useState('');
  // Buổi đang xem: buổi nhân viên bấm, không thì buổi của giờ đang chọn.
  const period =
    periods.find((item) => item.name === openPeriod) ??
    periods.find((item) => item.slots.includes(time)) ??
    periods[0];
  const days = Array.from({ length: DAYS_SHOWN }, (_, index) => addDays(today, index));
  const guestName = profile.values.full_name.trim();
  const guestPhone = profile.values.phone.trim();
  const missing = [!guestName && 'họ tên', !guestPhone && 'SĐT'].filter(Boolean);
  const requests = noteParts(draft.note);

  const pick = (choice: Partial<BookingDraft>) =>
    onChange({ ...draft, date, time, ...choice, freeTables: null });
  const toggleRequest = (request: string) => {
    const has = requests.some((part) => plain(part) === plain(request));
    onChange({
      ...draft,
      note: (has ? requests.filter((part) => plain(part) !== plain(request)) : [...requests, request]).join(
        ', ',
      ),
    });
  };

  const checkTables = async () => {
    const params = new URLSearchParams({ date, time, party_size: String(people) });
    const { tables } = await api<{ tables: FreeTable[] }>(`/api/v1/inbox/tables?${params}`);
    onChange({ ...draft, date, time, freeTables: tables });
  };
  const holdTable = async (table: FreeTable | null, area: string) => {
    if (missing.length) {
      updateDraft({ tab: 'guest' });
      throw new Error(`Cần ${missing.join(' và ')} của khách để giữ bàn. Điền ở tab Khách.`);
    }
    await profile.save();
    const booking = await api<Booking>(`${conversationPath(conversationId)}/bookings`, {
      method: 'POST',
      json: {
        date,
        time,
        party_size: people,
        guest_name: guestName,
        guest_phone: guestPhone,
        ...(table ? { table_id: table.id } : area && { area }),
        ...(draft.note.trim() && { notes: draft.note.trim() }),
      },
    });
    onChange({ ...draft, date, time, freeTables: null });
    setBooking(booking);
  };

  return (
    <div className="co-tbl">
      <div className="co-tbl-sum" aria-live="polite">
        <Icon name="calendar" />
        <strong>
          {capitalize(weekdayOf(date))}, {formatDayMonth(date)}
        </strong>
        <span className="co-tbl-sum-time">{time || '--:--'}</span>
        <span>
          <Icon name="users" />
          {people}
        </span>
      </div>

      <Part title="Ngày">
        <div className="co-tbl-days">
          {days.map((day, index) => (
            <button
              key={day}
              type="button"
              className={`co-tbl-day${day === date ? ' on' : ''}`}
              aria-pressed={day === date}
              aria-label={`${capitalize(weekdayOf(day))} ${formatDayMonth(day)}`}
              onClick={() => pick({ date: day })}
            >
              <small>{index === 0 ? 'Nay' : index === 1 ? 'Mai' : shortWeekday(day)}</small>
              <b>{day.slice(8, 10)}</b>
            </button>
          ))}
          <label
            className={`co-tbl-day co-tbl-cal${days.includes(date) ? '' : ' on'}`}
            title="Chọn ngày khác"
          >
            <Icon name="calendar" />
            <small>{days.includes(date) ? 'Khác' : formatDayMonth(date)}</small>
            <input
              type="date"
              min={today}
              aria-label="Chọn ngày khác"
              value={date}
              onChange={(event) => event.target.value && pick({ date: event.target.value })}
            />
          </label>
        </div>
      </Part>

      <Part title="Giờ đến">
        {!slots.length ? (
          <p className="co-fnb-hint">Hôm nay đã hết giờ nhận đặt bàn, chọn ngày khác nhé.</p>
        ) : (
          <>
            <div className="co-way co-tbl-periods" role="group" aria-label="Buổi">
              {periods.map((item) => (
                <button
                  key={item.name}
                  type="button"
                  className={`co-way-btn${item.name === period?.name ? ' on' : ''}`}
                  aria-pressed={item.name === period?.name}
                  onClick={() => setOpenPeriod(item.name)}
                >
                  {item.name}
                </button>
              ))}
            </div>
            <div className="co-tbl-slots">
              {period?.slots.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  className={`co-choice${slot === time ? ' on' : ''}`}
                  aria-pressed={slot === time}
                  onClick={() => pick({ time: slot })}
                >
                  {slot}
                </button>
              ))}
            </div>
          </>
        )}
      </Part>

      <Part title="Số người">
        <div className="co-tbl-people">
          <div className="co-qty" role="group" aria-label="Số người">
            <button
              type="button"
              aria-label="Bớt 1 người"
              disabled={people <= 1}
              onClick={() => pick({ people: people - 1 })}
            >
              −
            </button>
            <b>{people}</b>
            <button
              type="button"
              aria-label="Thêm 1 người"
              disabled={people >= MAX_PEOPLE}
              onClick={() => pick({ people: people + 1 })}
            >
              +
            </button>
          </div>
          {QUICK_PEOPLE.map((count) => (
            <button
              key={count}
              type="button"
              className={`co-choice${count === people ? ' on' : ''}`}
              aria-pressed={count === people}
              onClick={() => pick({ people: count })}
            >
              {count}
            </button>
          ))}
        </div>
      </Part>

      <Part title="Yêu cầu">
        <div className="co-bill-chips" role="group" aria-label="Yêu cầu nhanh">
          {REQUESTS.map((request) => {
            const isOn = requests.some((part) => plain(part) === plain(request));
            return (
              <button
                key={request}
                type="button"
                className={`co-nchip${isOn ? ' on' : ''}`}
                aria-pressed={isOn}
                onClick={() => toggleRequest(request)}
              >
                {request}
              </button>
            );
          })}
        </div>
        <input
          className="co-input co-tbl-note"
          maxLength={300}
          placeholder="Ghi chú thêm: mang bánh kem, dị ứng…"
          aria-label="Ghi chú đặt bàn"
          value={draft.note}
          onChange={(event) => onChange({ ...draft, note: event.target.value })}
        />
        {draft.area && (
          <p className="co-fnb-hint">
            Khách muốn ngồi: <b>{draft.area}</b>
          </p>
        )}
      </Part>

      <div className={`co-tbl-guest${missing.length ? ' missing' : ''}`}>
        <Icon name="user" />
        {missing.length ? (
          <span>
            Thiếu {missing.join(' và ')} của khách.{' '}
            <button type="button" className="co-link" onClick={() => updateDraft({ tab: 'guest' })}>
              Điền ở tab Khách
            </button>
          </span>
        ) : (
          <span>
            {guestName}, {guestPhone}
          </span>
        )}
      </div>

      {freeTables ? (
        <TableMap
          tables={freeTables}
          time={time}
          wantedArea={draft.area}
          onBack={() => onChange({ ...draft, freeTables: null })}
          onHold={holdTable}
        />
      ) : (
        <ActionButton className="primary co-tbl-go" disabled={!time} onAction={checkTables}>
          Xem bàn trống lúc {time || '--:--'}
        </ActionButton>
      )}
    </div>
  );
}

interface TableMapProps {
  tables: FreeTable[];
  time: string;
  wantedArea: string;
  onBack: () => void;
  onHold: (table: FreeTable | null, area: string) => Promise<void>;
}

/** Sơ đồ bàn trống theo khu: bấm một bàn để giữ đúng bàn đó, hoặc để quán xếp bàn vừa số người nhất. */
function TableMap({ tables, time, wantedArea, onBack, onHold }: TableMapProps) {
  const areas = [...new Set(tables.map((table) => table.area))];
  const matched = areas.find((area) => wantedArea && plain(area).includes(plain(wantedArea))) ?? '';
  const [picked, setPicked] = useState<FreeTable | null>(null);
  if (!tables.length)
    return (
      <div className="co-tbl-map bad">
        <strong>Lúc {time} đã hết bàn phù hợp</strong>
        <span>Thử giờ khác hoặc ngày khác nhé.</span>
        <button type="button" className="co-btn" onClick={onBack}>
          Chọn giờ khác
        </button>
      </div>
    );
  return (
    <div className="co-tbl-map">
      <div className="co-tbl-map-head">
        <strong>
          Còn {tables.length} bàn trống lúc {time}
        </strong>
        <button type="button" className="co-link" onClick={onBack}>
          Đổi giờ
        </button>
      </div>
      <button
        type="button"
        className={`co-tbl-auto${picked ? '' : ' on'}`}
        aria-pressed={!picked}
        onClick={() => setPicked(null)}
      >
        Để quán xếp bàn vừa số người{matched && ` (khu ${matched})`}
      </button>
      {areas.map((area) => (
        <div key={area} className="co-tbl-area">
          <span className="co-tbl-area-name">{area}</span>
          <div className="co-tbl-tiles">
            {tables
              .filter((table) => table.area === area)
              .map((table) => (
                <button
                  key={table.id}
                  type="button"
                  className={`co-tbl-tile${picked?.id === table.id ? ' on' : ''}`}
                  aria-pressed={picked?.id === table.id}
                  aria-label={`Bàn ${table.code}, ${table.seats} chỗ, khu ${table.area}`}
                  onClick={() => setPicked(table)}
                >
                  <b>{table.code}</b>
                  <small>{table.seats} chỗ</small>
                </button>
              ))}
          </div>
        </div>
      ))}
      <ActionButton
        className="primary co-tbl-go"
        onAction={() => onHold(picked, matched)}
        successMessage="Đã giữ bàn."
      >
        {picked ? `Giữ bàn ${picked.code}` : 'Giữ bàn'}
      </ActionButton>
    </div>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="co-tbl-part" aria-label={title}>
      <span className="co-bill-label">{title}</span>
      {children}
    </section>
  );
}
