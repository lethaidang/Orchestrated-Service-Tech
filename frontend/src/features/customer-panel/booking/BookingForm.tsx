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

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();

interface BookingFormProps {
  draft: BookingDraft;
  onChange: (draft: BookingDraft) => void;
}

/** Giữ bàn gọn trong một khung: ngày, buổi + giờ, số người, ghi chú; kiểm tra bàn trống rồi giữ. */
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
  const nearDays = [
    { date: today, label: 'Hôm nay' },
    { date: addDays(today, 1), label: 'Ngày mai' },
    { date: addDays(today, 2), label: capitalize(weekdayOf(addDays(today, 2))) },
  ];
  const guestName = profile.values.full_name.trim();
  const guestPhone = profile.values.phone.trim();
  const missing = [!guestName && 'họ tên', !guestPhone && 'SĐT'].filter(Boolean);

  const pick = (choice: Partial<BookingDraft>) =>
    onChange({ ...draft, date, time, ...choice, freeTables: null });

  const checkTables = async () => {
    const params = new URLSearchParams({ date, time, party_size: String(people) });
    const { tables } = await api<{ tables: FreeTable[] }>(`/api/v1/inbox/tables?${params}`);
    onChange({ ...draft, date, time, freeTables: tables });
  };
  const holdTable = async (area: string) => {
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
        ...(area && { area }),
        ...(draft.note.trim() && { notes: draft.note.trim() }),
      },
    });
    onChange({ ...draft, date, time, freeTables: null });
    setBooking(booking);
  };

  return (
    <div className="co-hold">
      <div className="co-hold-sum" aria-live="polite">
        <Icon name="calendar" />
        <strong>
          {capitalize(weekdayOf(date))} {formatDayMonth(date)}
        </strong>
        <span>{time || '--:--'}</span>
        <span>
          <Icon name="users" />
          {people} người
        </span>
      </div>

      <Row label="Ngày">
        <div className="co-hold-days">
          {nearDays.map((day) => (
            <Choice key={day.date} isOn={day.date === date} onClick={() => pick({ date: day.date })}>
              {day.label}
            </Choice>
          ))}
          <input
            className={`co-input co-hold-date${nearDays.some((day) => day.date === date) ? '' : ' on'}`}
            type="date"
            min={today}
            aria-label="Chọn ngày khác"
            value={date}
            onChange={(event) => event.target.value && pick({ date: event.target.value })}
          />
        </div>
      </Row>

      <Row label="Giờ đến">
        {!slots.length ? (
          <p className="co-fnb-hint">Hôm nay đã hết giờ nhận đặt bàn, chọn ngày khác nhé.</p>
        ) : (
          <>
            <div className="co-hold-periods" role="group" aria-label="Buổi">
              {periods.map((item) => (
                <Choice
                  key={item.name}
                  isOn={item.name === period?.name}
                  onClick={() => setOpenPeriod(item.name)}
                >
                  {item.name}
                </Choice>
              ))}
            </div>
            <div className="co-hold-slots">
              {period?.slots.map((slot) => (
                <Choice key={slot} isOn={slot === time} onClick={() => pick({ time: slot })}>
                  {slot}
                </Choice>
              ))}
            </div>
          </>
        )}
      </Row>

      <Row label="Số người">
        <div className="co-hold-people">
          <div className="co-hold-step">
            <button
              type="button"
              className="co-btn"
              aria-label="Bớt 1 người"
              disabled={people <= 1}
              onClick={() => pick({ people: people - 1 })}
            >
              −
            </button>
            <b>{people}</b>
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
          {QUICK_PEOPLE.map((count) => (
            <Choice key={count} isOn={count === people} onClick={() => pick({ people: count })}>
              {count}
            </Choice>
          ))}
        </div>
      </Row>

      <label className="co-hold-note">
        <span>Ghi chú</span>
        <input
          className="co-input"
          maxLength={300}
          placeholder="Ghế em bé, sinh nhật, ngồi ngoài trời…"
          value={draft.note}
          onChange={(event) => onChange({ ...draft, note: event.target.value })}
        />
      </label>
      {draft.area && (
        <p className="co-hold-want">
          Khách muốn ngồi: <b>{draft.area}</b>
        </p>
      )}

      <div className={`co-hold-guest${missing.length ? ' missing' : ''}`}>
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
            {guestName} · {guestPhone}
          </span>
        )}
      </div>

      {freeTables ? (
        <FreeTableResult tables={freeTables} wantedArea={draft.area} onHold={holdTable} />
      ) : (
        <ActionButton className="primary co-hold-check" disabled={!time} onAction={checkTables}>
          Kiểm tra bàn trống
        </ActionButton>
      )}
    </div>
  );
}

interface FreeTableResultProps {
  tables: FreeTable[];
  wantedArea: string;
  onHold: (area: string) => Promise<void>;
}

/** Bàn trống theo khu; khu khách muốn (nếu khớp) được chọn sẵn. Máy chủ chọn bàn vừa số người nhất trong khu. */
function FreeTableResult({ tables, wantedArea, onHold }: FreeTableResultProps) {
  const areas = [...new Set(tables.map((table) => table.area))];
  const matched = areas.find((area) => wantedArea && plain(area).includes(plain(wantedArea))) ?? '';
  const [area, setArea] = useState(matched);
  if (!tables.length)
    return (
      <div className="co-hold-result bad">
        <strong>Khung giờ này đã hết bàn phù hợp</strong>
        <span>Thử giờ khác hoặc ngày khác nhé.</span>
      </div>
    );
  const best = tables.find((table) => !area || table.area === area) ?? tables[0]; // máy chủ xếp bàn vừa nhất lên đầu
  return (
    <div className="co-hold-result">
      <div className="co-hold-result-head">
        <strong>Còn {tables.length} bàn trống</strong>
        <span className="co-hold-table">{best.code}</span>
      </div>
      {areas.length > 1 && (
        <div className="co-hold-areas" role="group" aria-label="Khu">
          <Choice isOn={!area} onClick={() => setArea('')}>
            Khu nào cũng được
          </Choice>
          {areas.map((name) => (
            <Choice key={name} isOn={name === area} onClick={() => setArea(name)}>
              {name}
            </Choice>
          ))}
        </div>
      )}
      <span className="co-hold-result-sub">
        Bàn {best.code} · {best.area} · {best.seats} chỗ
      </span>
      <ActionButton className="primary" onAction={() => onHold(area)} successMessage="Đã giữ bàn.">
        Giữ bàn {best.code}
      </ActionButton>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="co-hold-row">
      <span className="co-hold-label">{label}</span>
      <div className="co-hold-row-body">{children}</div>
    </div>
  );
}

interface ChoiceProps {
  isOn: boolean;
  onClick: () => void;
  children: ReactNode;
}

function Choice({ isOn, onClick, children }: ChoiceProps) {
  return (
    <button type="button" className={`co-choice${isOn ? ' on' : ''}`} aria-pressed={isOn} onClick={onClick}>
      {children}
    </button>
  );
}
