import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { api } from '../../../shared/api/client';
import { Icon } from '../../../shared/ui/Icon';
import { conversationPath } from '../../inbox/queries';
import type { Booking } from '../../inbox/types';
import { ActionButton } from '../ActionButton';
import { usePanel } from '../PanelContext';
import {
  addDays,
  bookingSlots,
  formatDayMonth,
  groupByPeriod,
  resolveSlot,
  shopDate,
  weekdayOf,
} from './bookingTime';

interface FreeTable {
  id: string;
  code: string;
  area: string;
  seats: number;
}

export interface BookingDraft {
  date: string;
  time: string;
  people: number;
  /** Bàn trống theo lần kiểm tra gần nhất; đổi lựa chọn thì phải kiểm tra lại. */
  freeTables: FreeTable[] | null;
}

export const EMPTY_BOOKING: BookingDraft = { date: '', time: '', people: 2, freeTables: null };

const MAX_PEOPLE = 50;
const QUICK_PEOPLE = [2, 4, 6, 8, 10];

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

interface BookingFormProps {
  draft: BookingDraft;
  onChange: (draft: BookingDraft) => void;
}

export function BookingForm({ draft, onChange }: BookingFormProps) {
  const { conversationId, profile, setBooking } = usePanel();
  const { data: shop } = useQuery({
    queryKey: ['shop'],
    queryFn: () => api<{ open_time?: string; close_time?: string }>('/api/v1/inbox/shop'),
  });
  const now = new Date();
  const today = shopDate(now);
  const date = draft.date >= today ? draft.date : today;
  const slots = bookingSlots(date, shop?.open_time || '07:00', shop?.close_time || '22:00', now);
  const time = resolveSlot(slots, draft.time);
  const { people, freeTables } = draft;
  const nearDays = [
    { date: today, label: 'Hôm nay' },
    { date: addDays(today, 1), label: 'Ngày mai' },
    { date: addDays(today, 2), label: weekdayOf(addDays(today, 2)) },
  ];

  const pick = (choice: Partial<BookingDraft>) =>
    onChange({ date, time, people, ...choice, freeTables: null });

  const checkTables = async () => {
    const params = new URLSearchParams({ date, time, party_size: String(people) });
    const { tables } = await api<{ tables: FreeTable[] }>(`/api/v1/inbox/tables?${params}`);
    onChange({ date, time, people, freeTables: tables });
  };
  const holdTable = async () => {
    await profile.save();
    const booking = await api<Booking>(`${conversationPath(conversationId)}/bookings`, {
      method: 'POST',
      json: {
        date,
        time,
        party_size: people,
        guest_name: profile.values.full_name,
        guest_phone: profile.values.phone,
      },
    });
    onChange({ date, time, people, freeTables: null });
    setBooking(booking);
  };

  return (
    <>
      <div className="co-book-form">
        <div className="co-book-hero">
          <Icon name="calendar" />
          <div>
            <strong>Giữ bàn cho khách</strong>
            <span>Chọn ngày, giờ đến và số người</span>
          </div>
        </div>
        <div className="co-book-body">
          <FormSection label="Ngày">
            <div className="co-book-days">
              {nearDays.map((day) => (
                <Choice
                  key={day.date}
                  className="co-book-day"
                  isOn={day.date === date}
                  onClick={() => pick({ date: day.date })}
                >
                  <b>{day.label}</b>
                  <small>{formatDayMonth(day.date)}</small>
                </Choice>
              ))}
              <label className={`co-book-day other${nearDays.some((day) => day.date === date) ? '' : ' on'}`}>
                <b>Khác</b>
                <input
                  className="co-input co-book-other"
                  type="date"
                  min={today}
                  value={date}
                  onChange={(event) => pick({ date: event.target.value })}
                />
              </label>
            </div>
          </FormSection>
          <FormSection label="Giờ đến">
            <div className="co-book-times">
              {!slots.length && (
                <p className="co-fnb-hint">Hôm nay đã hết giờ nhận đặt bàn, chọn ngày khác nhé.</p>
              )}
              {groupByPeriod(slots).map((period) => (
                <div key={period.name} className="co-book-period">
                  <small>{period.name}</small>
                  <div className="co-book-slots">
                    {period.slots.map((slot) => (
                      <Choice
                        key={slot}
                        className="co-book-slot"
                        isOn={slot === time}
                        onClick={() => pick({ time: slot })}
                      >
                        {slot}
                      </Choice>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </FormSection>
          <FormSection label="Số người">
            <div className="co-book-people-row">
              <div className="co-dish-qty co-book-people">
                <button
                  type="button"
                  className="co-btn"
                  aria-label="Bớt 1 người"
                  disabled={people <= 1}
                  onClick={() => pick({ people: people - 1 })}
                >
                  −
                </button>
                <b>
                  <Icon name="users" />
                  {people} người
                </b>
                <button
                  type="button"
                  className="co-btn"
                  aria-label="Thêm 1 người"
                  disabled={people >= MAX_PEOPLE}
                  onClick={() => pick({ people: people + 1 })}
                >
                  +
                </button>
              </div>
              <div className="co-book-quick">
                {QUICK_PEOPLE.map((count) => (
                  <Choice
                    key={count}
                    className="co-book-slot"
                    isOn={count === people}
                    onClick={() => pick({ people: count })}
                  >
                    {count}
                  </Choice>
                ))}
              </div>
            </div>
          </FormSection>
        </div>
      </div>
      <div className="co-book-sum">
        <Icon name="clock" />
        <span>
          {capitalize(weekdayOf(date))} {formatDayMonth(date)}
          {time && ` · ${time}`} · {people} người
        </span>
      </div>
      {freeTables && <FreeTableResult tables={freeTables} onHold={holdTable} />}
      {!freeTables?.length && (
        <ActionButton className="primary co-book-check" disabled={!time} onAction={checkTables}>
          Kiểm tra bàn trống
        </ActionButton>
      )}
    </>
  );
}

function FreeTableResult({ tables, onHold }: { tables: FreeTable[]; onHold: () => Promise<void> }) {
  const [best] = tables; // máy chủ xếp bàn vừa số người nhất lên đầu
  if (!best)
    return (
      <div className="co-book-result bad">
        <strong>Khung giờ này đã hết bàn phù hợp</strong>
        <span>Thử giờ khác hoặc ngày khác nhé.</span>
      </div>
    );
  return (
    <div className="co-book-result">
      <div className="co-book-result-head">
        <strong>Còn {tables.length} bàn trống</strong>
        <span className="co-book-table">{best.code}</span>
      </div>
      <span>
        Gợi ý {best.code} · {best.area} · {best.seats} chỗ
      </span>
      <ActionButton className="co-book-hold" onAction={onHold} successMessage="Đã giữ bàn.">
        Giữ bàn {best.code}
      </ActionButton>
    </div>
  );
}

function FormSection({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="co-book-sec">
      <span className="co-book-label">{label}</span>
      {children}
    </div>
  );
}

interface ChoiceProps {
  className: string;
  isOn: boolean;
  onClick: () => void;
  children: ReactNode;
}

function Choice({ className, isOn, onClick, children }: ChoiceProps) {
  return (
    <button
      type="button"
      className={`${className}${isOn ? ' on' : ''}`}
      aria-pressed={isOn}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
