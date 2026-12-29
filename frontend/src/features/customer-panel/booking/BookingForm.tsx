import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { api } from '../../../shared/api/client';
import { errorMessage } from '../../../shared/lib/errors';
import { Icon, type IconName } from '../../../shared/ui/Icon';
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
  shortWeekday,
  weekdayOf,
} from './bookingTime';

const MAX_PEOPLE = 50;
const QUICK_PEOPLE = [2, 4, 6, 8];
const DAYS_SHOWN = 6;
// Yêu cầu hay gặp khi đặt bàn: bấm để thêm / bỏ vào ghi chú.
const REQUESTS = ['Ghế em bé', 'Sinh nhật', 'Kỷ niệm', 'Ngồi ngoài trời', 'Phòng riêng', 'Gần cửa sổ'];

type Picker = 'date' | 'time' | 'people';

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();
const noteParts = (note: string) =>
  note
    .split(/\s*,\s*/)
    .map((part) => part.trim())
    .filter(Boolean);

interface BookingFormProps {
  draft: BookingDraft;
  onChange: (draft: BookingDraft) => void;
}

/**
 * Giữ bàn kiểu app đặt bàn: ba ô Ngày / Giờ đến / Số người trên một hàng (bấm ô nào mở phần chọn ô đó),
 * bàn trống tự hiện theo lựa chọn, chọn bàn (hoặc để quán xếp), thêm yêu cầu rồi giữ bàn.
 */
export function BookingForm({ draft, onChange }: BookingFormProps) {
  const { conversationId, profile, setBooking, updateDraft } = usePanel();
  const queryClient = useQueryClient();
  const { data: shop } = useQuery({
    queryKey: ['shop'],
    queryFn: () => api<{ open_time?: string; close_time?: string }>('/api/v1/inbox/shop'),
  });
  const now = new Date();
  const today = shopDate(now);
  const date = draft.date >= today ? draft.date : today;
  const slots = bookingSlots(date, shop?.open_time || '07:00', shop?.close_time || '22:00', now);
  const time = resolveSlot(slots, draft.time);
  const { people } = draft;
  const [open, setOpen] = useState<Picker | ''>('');
  const [pickedId, setPickedId] = useState('');
  const guestName = profile.values.full_name.trim();
  const guestPhone = profile.values.phone.trim();
  const missing = [!guestName && 'họ tên', !guestPhone && 'SĐT'].filter(Boolean);
  const requests = noteParts(draft.note);

  // Bàn trống tự tải lại mỗi khi đổi ngày, giờ, số người.
  const free = useQuery({
    queryKey: ['free-tables', date, time, people],
    queryFn: async () => {
      const params = new URLSearchParams({ date, time, party_size: String(people) });
      return (await api<{ tables: FreeTable[] }>(`/api/v1/inbox/tables?${params}`)).tables;
    },
    enabled: Boolean(time),
    staleTime: 0,
  });
  const tables = free.data ?? [];
  const picked = tables.find((table) => table.id === pickedId) ?? null;
  const areas = [...new Set(tables.map((table) => table.area))];
  const wantedArea = areas.find((area) => draft.area && plain(area).includes(plain(draft.area))) ?? '';

  const pick = (choice: Partial<BookingDraft>) => {
    onChange({ ...draft, date, time, ...choice });
    setPickedId('');
  };
  const toggleRequest = (request: string) => {
    const has = requests.some((part) => plain(part) === plain(request));
    onChange({
      ...draft,
      note: (has ? requests.filter((part) => plain(part) !== plain(request)) : [...requests, request]).join(
        ', ',
      ),
    });
  };
  const holdTable = async () => {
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
        ...(picked ? { table_id: picked.id } : wantedArea && { area: wantedArea }),
        ...(draft.note.trim() && { notes: draft.note.trim() }),
      },
    });
    onChange({ ...draft, date, time });
    setPickedId('');
    void queryClient.invalidateQueries({ queryKey: ['free-tables'] });
    setBooking(booking);
  };

  return (
    <div className="co-tbl">
      <div className="co-tbl-pick" role="group" aria-label="Ngày, giờ, số người">
        <PickButton
          icon="calendar"
          label="Ngày"
          value={`${shortWeekday(date)}, ${formatDayMonth(date)}`}
          isOpen={open === 'date'}
          onClick={() => setOpen(open === 'date' ? '' : 'date')}
        />
        <PickButton
          icon="clock"
          label="Giờ đến"
          value={time || '--:--'}
          isOpen={open === 'time'}
          onClick={() => setOpen(open === 'time' ? '' : 'time')}
        />
        <PickButton
          icon="users"
          label="Số người"
          value={String(people)}
          isOpen={open === 'people'}
          onClick={() => setOpen(open === 'people' ? '' : 'people')}
        />
      </div>
      {open === 'date' && (
        <DayPicker
          today={today}
          date={date}
          onPick={(day) => {
            pick({ date: day });
            setOpen('time');
          }}
        />
      )}
      {open === 'time' && (
        <TimePicker
          slots={slots}
          time={time}
          onPick={(slot) => {
            pick({ time: slot });
            setOpen('');
          }}
        />
      )}
      {open === 'people' && <PeoplePicker people={people} onPick={(count) => pick({ people: count })} />}

      <Part
        title={
          time ? `Bàn trống lúc ${time}, ${capitalize(weekdayOf(date))} ${formatDayMonth(date)}` : 'Bàn trống'
        }
      >
        {!time ? (
          <p className="co-fnb-hint">Hôm nay đã hết giờ nhận đặt bàn, chọn ngày khác nhé.</p>
        ) : free.isPending ? (
          <p className="co-fnb-hint">Đang xem bàn trống…</p>
        ) : free.error ? (
          <p className="co-fnb-hint bad">Không xem được bàn trống: {errorMessage(free.error)}</p>
        ) : !tables.length ? (
          <p className="co-tbl-none">
            Đã hết bàn cho {people} người lúc này. Thử giờ khác hoặc ngày khác nhé.
          </p>
        ) : (
          <TableMap
            tables={tables}
            areas={areas}
            pickedId={pickedId}
            wantedArea={wantedArea}
            onPick={setPickedId}
          />
        )}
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
          className="co-bill-note"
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

      <ActionButton
        className="primary co-tbl-go"
        disabled={!time || !tables.length}
        onAction={holdTable}
        successMessage="Đã giữ bàn."
      >
        {picked ? `Giữ bàn ${picked.code}` : 'Giữ bàn'} · {time || '--:--'} · {people} người
      </ActionButton>
    </div>
  );
}

interface PickButtonProps {
  icon: IconName;
  label: string;
  value: string;
  isOpen: boolean;
  onClick: () => void;
}

function PickButton({ icon, label, value, isOpen, onClick }: PickButtonProps) {
  return (
    <button
      type="button"
      className={`co-tbl-pill${isOpen ? ' on' : ''}`}
      aria-expanded={isOpen}
      aria-label={`${label}: ${value}`}
      onClick={onClick}
    >
      <small>
        <Icon name={icon} />
        {label}
      </small>
      <b>{value}</b>
    </button>
  );
}

function DayPicker({ today, date, onPick }: { today: string; date: string; onPick: (day: string) => void }) {
  const days = Array.from({ length: DAYS_SHOWN }, (_, index) => addDays(today, index));
  return (
    <div className="co-tbl-drop co-tbl-days">
      {days.map((day, index) => (
        <button
          key={day}
          type="button"
          className={`co-tbl-day${day === date ? ' on' : ''}`}
          aria-pressed={day === date}
          aria-label={`${capitalize(weekdayOf(day))} ${formatDayMonth(day)}`}
          onClick={() => onPick(day)}
        >
          <small>{index === 0 ? 'Nay' : index === 1 ? 'Mai' : shortWeekday(day)}</small>
          <b>{day.slice(8, 10)}</b>
        </button>
      ))}
      <label className={`co-tbl-day co-tbl-cal${days.includes(date) ? '' : ' on'}`} title="Chọn ngày khác">
        <Icon name="calendar" />
        <small>{days.includes(date) ? 'Khác' : formatDayMonth(date)}</small>
        <input
          type="date"
          min={today}
          aria-label="Chọn ngày khác"
          value={date}
          onChange={(event) => event.target.value && onPick(event.target.value)}
        />
      </label>
    </div>
  );
}

function TimePicker({
  slots,
  time,
  onPick,
}: {
  slots: string[];
  time: string;
  onPick: (slot: string) => void;
}) {
  const periods = groupByPeriod(slots);
  const [openPeriod, setOpenPeriod] = useState('');
  // Buổi đang xem: buổi nhân viên bấm, không thì buổi của giờ đang chọn.
  const period =
    periods.find((item) => item.name === openPeriod) ??
    periods.find((item) => item.slots.includes(time)) ??
    periods[0];
  if (!slots.length)
    return <p className="co-tbl-drop co-fnb-hint">Hôm nay đã hết giờ nhận đặt bàn, chọn ngày khác nhé.</p>;
  return (
    <div className="co-tbl-drop">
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
            onClick={() => onPick(slot)}
          >
            {slot}
          </button>
        ))}
      </div>
    </div>
  );
}

function PeoplePicker({ people, onPick }: { people: number; onPick: (count: number) => void }) {
  return (
    <div className="co-tbl-drop co-tbl-people">
      <div className="co-qty" role="group" aria-label="Số người">
        <button
          type="button"
          aria-label="Bớt 1 người"
          disabled={people <= 1}
          onClick={() => onPick(people - 1)}
        >
          −
        </button>
        <b>{people}</b>
        <button
          type="button"
          aria-label="Thêm 1 người"
          disabled={people >= MAX_PEOPLE}
          onClick={() => onPick(people + 1)}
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
          onClick={() => onPick(count)}
        >
          {count}
        </button>
      ))}
    </div>
  );
}

interface TableMapProps {
  tables: FreeTable[];
  areas: string[];
  pickedId: string;
  wantedArea: string;
  onPick: (id: string) => void;
}

/** Sơ đồ bàn trống theo khu: bấm một bàn để giữ đúng bàn đó, hoặc để quán xếp bàn vừa số người nhất. */
function TableMap({ tables, areas, pickedId, wantedArea, onPick }: TableMapProps) {
  return (
    <div className="co-tbl-map">
      <button
        type="button"
        className={`co-tbl-auto${pickedId ? '' : ' on'}`}
        aria-pressed={!pickedId}
        onClick={() => onPick('')}
      >
        Để quán xếp bàn{wantedArea && ` (khu ${wantedArea})`}
        <small>{tables.length} bàn trống</small>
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
                  className={`co-tbl-tile${pickedId === table.id ? ' on' : ''}`}
                  aria-pressed={pickedId === table.id}
                  aria-label={`Bàn ${table.code}, ${table.seats} chỗ, khu ${table.area}`}
                  onClick={() => onPick(table.id)}
                >
                  <b>{table.code}</b>
                  <small>{table.seats} chỗ</small>
                </button>
              ))}
          </div>
        </div>
      ))}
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
