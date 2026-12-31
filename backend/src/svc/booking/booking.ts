// Booking-service: bàn của quán và đặt bàn. Sở hữu dữ liệu: svc_booking.dining_tables, svc_booking.table_bookings.
import { query, transaction } from '../../db.js';
import { broadcast } from '../../shared/events.js';
import { FnbError } from '../../shared/errors.js';
import { makeCode, plain } from '../../shared/text.js';
import { getShop, vnTime, checkOpen } from '../shop/index.js';
import { pinConversation, staffNote } from '../inbox/index.js';

export const BOOKING_STATUSES = ['booked', 'seated', 'completed', 'cancelled', 'no_show'] as const;

// Khách nói "ngoài trời" mà quán đặt tên khu là "Sân vườn": đổi sang đúng tên khu của quán, để không báo hết bàn oan.
const SAME_AREA = [
  /ngoai troi|\bsan\b|ban cong|via he|outdoor|outside|terrace|garden/,
  /trong nha|may lanh|phong lanh|indoor|inside/,
  /phong rieng|\bvip\b|private/,
];
async function shopArea(propertyId: string, said: string): Promise<string | null> {
  const areas = (
    await query<any>(
      'select distinct area from svc_booking.dining_tables where property_id=$1 and is_active and area is not null',
      [propertyId],
    )
  ).rows.map((r: any) => String(r.area));
  const want = plain(said);
  const group = SAME_AREA.find((words) => words.test(want));
  return (
    areas.find((area) => plain(area) === want) ??
    areas.find((area) => plain(area).includes(want) || want.includes(plain(area))) ??
    areas.find((area) => group?.test(plain(area))) ??
    null
  );
}

// Bàn trống: đủ chỗ và không trùng giờ với đặt bàn khác (mỗi lượt giữ bàn 2 tiếng)
interface TableCheck {
  date: string;
  time: string;
  party_size: number;
  available: boolean;
  areas: string[];
  tables: { id: string; code: string; area: string; seats: number }[];
  /** Khu khách hỏi không có ở quán. */
  area_note?: string;
  /** Khu khách hỏi đã kín: các khu khác còn bàn đủ chỗ. */
  other_areas?: string[];
}
export async function checkTables(
  propertyId: string,
  date: string,
  time: string,
  partySize: number,
  area?: string,
): Promise<TableCheck> {
  const n = Number(partySize);
  if (!Number.isInteger(n) || n < 1 || n > 50) throw new FnbError('Số người phải từ 1 đến 50.');
  const s = await getShop(propertyId);
  const when = vnTime(date, time);
  checkOpen(s, when, 'Giờ đặt bàn');
  const wanted = area ? await shopArea(propertyId, area) : null;
  const rows = (
    await query<any>(
      `select t.id,t.code,t.area,t.seats from svc_booking.dining_tables t
   where t.property_id=$1 and t.is_active and t.seats>=$2 and ($4::text is null or t.area=$4)
   and not exists(select 1 from svc_booking.table_bookings b where b.table_id=t.id and b.status in ('booked','seated')
     and tstzrange(b.booked_at,b.booked_at+make_interval(mins=>b.duration_minutes)) && tstzrange($3::timestamptz,$3::timestamptz+interval '120 minutes'))
   order by t.seats,t.code`,
      [propertyId, n, when.toISOString(), wanted],
    )
  ).rows;
  return {
    date,
    time,
    party_size: n,
    available: rows.length > 0,
    areas: [...new Set(rows.map((r: any) => r.area))],
    tables: rows,
    ...(wanted &&
      !rows.length && { other_areas: (await checkTables(propertyId, date, time, partySize)).areas }),
    // khu khách hỏi không có ở quán: vẫn trả bàn trống các khu khác, nói rõ để không hứa nhầm khu
    ...(area && !wanted && { area_note: `Quán không có khu "${area}". Các khu còn bàn: xem areas.` }),
  };
}

export async function bookTable(propertyId: string, b: any) {
  if (!String(b.guest_name || '').trim() || !String(b.guest_phone || '').trim())
    throw new FnbError('Cần họ tên và số điện thoại để giữ bàn.');
  const partySize = Number(b.party_size);
  if (!Number.isInteger(partySize) || partySize < 1 || partySize > 50)
    throw new FnbError('Số người phải từ 1 đến 50.');
  const shop = await getShop(propertyId);
  const when = vnTime(b.date, b.time);
  checkOpen(shop, when, 'Giờ đặt bàn');
  const area = b.area ? await shopArea(propertyId, String(b.area)) : null;
  // nhân viên chọn đúng một bàn trên sơ đồ; không chọn thì quán xếp bàn vừa số người nhất
  const tableId = typeof b.table_id === 'string' && /^[0-9a-f-]{36}$/i.test(b.table_id) ? b.table_id : null;
  if (b.table_id && !tableId) throw new FnbError('Bàn không hợp lệ.');

  // Serialize bookings for eligible table rows. A second statement checks availability
  // after locks are acquired, so concurrent API instances cannot both reserve one table.
  const { row: r, table } = await transaction(async (run) => {
    await run(
      `select id from svc_booking.dining_tables
       where property_id=$1 and is_active and seats >= $2 and ($3::text is null or area=$3)
         and ($4::uuid is null or id=$4)
       order by seats,code for update`,
      [propertyId, partySize, area, tableId],
    );
    const table = (
      await run<any>(
        `select t.id,t.code,t.area,t.seats from svc_booking.dining_tables t
         where t.property_id=$1 and t.is_active and t.seats >= $2 and ($4::text is null or t.area=$4)
           and ($5::uuid is null or t.id=$5)
           and not exists(
             select 1 from svc_booking.table_bookings b
              where b.table_id=t.id and b.status in ('booked','seated')
                and tstzrange(b.booked_at,b.booked_at+make_interval(mins=>b.duration_minutes))
                    && tstzrange($3::timestamptz,$3::timestamptz+interval '120 minutes')
           )
         order by t.seats,t.code limit 1`,
        [propertyId, partySize, when.toISOString(), area, tableId],
      )
    ).rows[0];
    if (!table && tableId)
      throw new FnbError('Bàn này vừa có người giữ hoặc không đủ chỗ, chọn bàn khác nhé.', 409);
    if (!table) throw new FnbError('Khung giờ này đã hết bàn phù hợp, anh/chị chọn giờ khác giúp em ạ.', 409);
    const row = (
      await run<any>(
        `insert into svc_booking.table_bookings(property_id,conversation_id,code,guest_name,guest_phone,party_size,booked_at,table_id,area,notes,source)
         values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning *`,
        [
          propertyId,
          b.conversation_id || null,
          makeCode('BAN'),
          String(b.guest_name).trim(),
          String(b.guest_phone).trim(),
          partySize,
          when.toISOString(),
          table.id,
          table.area,
          b.notes || null,
          b.source || 'ai_chat',
        ],
      )
    ).rows[0];
    return { row, table };
  });
  await pinConversation(r.conversation_id, true); // có đặt bàn → ghim hội thoại lên đầu cho tới khi khách đến / huỷ
  const out = bookingPayload({ ...r, table_code: table.code });
  await broadcast('booking.updated', out, propertyId);
  return out;
}

export async function updateBooking(propertyId: string, id: string, b: any) {
  if (b.status !== undefined && !BOOKING_STATUSES.includes(b.status))
    throw new FnbError('Trạng thái đặt bàn không hợp lệ.');
  const before = (
    await query<any>('select status from svc_booking.table_bookings where id=$1 and property_id=$2', [
      id,
      propertyId,
    ])
  ).rows[0];
  const r = (
    await query<any>(
      `update svc_booking.table_bookings set status=coalesce($3,status),notes=case when $4::boolean then $5 else notes end where id=$1 and property_id=$2 returning *`,
      [id, propertyId, b.status || null, b.notes !== undefined, b.notes ?? null],
    ).catch((e: any) => {
      // mở lại lượt đã huỷ trong khi bàn đã có khách khác giữ giờ đó (migration 0049 chặn trùng giờ)
      if (e?.code === '23P01') throw new FnbError('Bàn này đã có khách khác giữ vào giờ đó.', 409);
      throw e;
    })
  ).rows[0];
  if (!r) throw new FnbError('Không tìm thấy đặt bàn.', 404);
  // Khách đã đến / huỷ → bỏ ghim và ghi chú nội bộ (khách không thấy).
  if (before.status !== r.status && (r.status === 'seated' || r.status === 'cancelled'))
    await pinConversation(r.conversation_id, false);
  if (before.status !== r.status && r.status === 'seated')
    await staffNote(r.conversation_id, `✅ Khách đã đến — đặt bàn ${r.code}, ${r.party_size} người.`);
  if (before.status !== r.status && r.status === 'cancelled')
    await staffNote(r.conversation_id, `❌ Khách huỷ đặt bàn — ${r.code}, ${r.party_size} người.`);
  const t = r.table_id
    ? (await query<any>('select code from svc_booking.dining_tables where id=$1', [r.table_id])).rows[0]
    : null;
  const out = bookingPayload({ ...r, table_code: t?.code });
  await broadcast('booking.updated', out, propertyId);
  return out;
}

/** Bàn còn giữ, sửa được theo ý mới của khách. */
export async function bookingForEdit(propertyId: string, conversationId: string, id: string) {
  const b = (
    await query<any>(
      `select b.*,t.code table_code from svc_booking.table_bookings b left join svc_booking.dining_tables t on t.id=b.table_id
        where b.id=$1 and b.property_id=$2 and b.conversation_id=$3 and b.status='booked'`,
      [id, propertyId, conversationId],
    )
  ).rows[0];
  return b ? { ...bookingPayload(b), chat_read_id: Number(b.chat_read_id ?? 0) } : null;
}
/** Tên, SĐT của bàn đang giữ theo hồ sơ khách. */
export async function updateBookingContact(
  propertyId: string,
  conversationId: string,
  name: string,
  phone: string,
) {
  const rows = (
    await query<any>(
      `update svc_booking.table_bookings b set guest_name=$3,guest_phone=$4
        where property_id=$1 and conversation_id=$2 and status='booked' and (guest_name<>$3 or guest_phone<>$4)
        returning *,(select code from svc_booking.dining_tables where id=b.table_id) table_code`,
      [propertyId, conversationId, name, phone],
    )
  ).rows;
  for (const row of rows) await broadcast('booking.updated', bookingPayload(row), propertyId);
}
/** Tin nhắn đã nằm trong lượt đặt bàn gần nhất. */
export async function lastBookingMark(
  conversationId: string,
): Promise<{ at: string | null; read_id: number }> {
  const r = (
    await query<any>(
      'select created_at t,chat_read_id read_id from svc_booking.table_bookings where conversation_id=$1 order by created_at desc limit 1',
      [conversationId],
    )
  ).rows[0];
  return { at: r?.t ?? null, read_id: Number(r?.read_id ?? 0) };
}

/** Đổi giờ, số người, khu của bàn đang giữ. Bàn cũ còn hợp thì giữ, không thì xếp bàn trống khác; hết bàn thì không đổi gì. */
export async function changeBooking(
  propertyId: string,
  id: string,
  b: {
    date?: string;
    time?: string;
    party_size?: number;
    area?: string;
    notes?: string;
    chat_read_id?: number;
  },
) {
  const when = b.date && b.time ? vnTime(b.date, b.time) : null;
  if (when) checkOpen(await getShop(propertyId), when, 'Giờ đặt bàn');
  const area = b.area ? await shopArea(propertyId, b.area) : null;
  if (b.area && !area) throw new FnbError(`Quán không có khu "${b.area}".`);
  const row = await transaction(async (run) => {
    const old = (
      await run<any>(
        "select * from svc_booking.table_bookings where id=$1 and property_id=$2 and status='booked' for update",
        [id, propertyId],
      )
    ).rows[0];
    if (!old) throw new FnbError('Bàn này không còn giữ nữa.', 409);
    const people = b.party_size ?? old.party_size,
      at = when ?? new Date(old.booked_at);
    await run(
      'select id from svc_booking.dining_tables where property_id=$1 and is_active and seats>=$2 order by seats,code for update',
      [propertyId, people],
    );
    // chỉ thêm ghi chú: giữ nguyên bàn
    const isMove = when || b.party_size !== undefined || area;
    const table = isMove
      ? (
          await run<any>(
            `select t.id,t.area from svc_booking.dining_tables t
              where t.property_id=$1 and t.is_active and t.seats>=$2 and ($4::text is null or t.area=$4)
                and not exists(
                  select 1 from svc_booking.table_bookings o
                   where o.table_id=t.id and o.id<>$5 and o.status in ('booked','seated')
                     and tstzrange(o.booked_at,o.booked_at+make_interval(mins=>o.duration_minutes))
                         && tstzrange($3::timestamptz,$3::timestamptz+make_interval(mins=>$6::int))
                )
              order by (t.id=$7::uuid) desc nulls last,(t.area=$8::text) desc nulls last,t.seats,t.code limit 1`,
            [propertyId, people, at.toISOString(), area, id, old.duration_minutes, old.table_id, old.area],
          )
        ).rows[0]
      : { id: old.table_id, area: old.area };
    if (!table) throw new FnbError('Khung giờ này hết bàn phù hợp.', 409);
    return (
      await run<any>(
        `update svc_booking.table_bookings set booked_at=$3,party_size=$4,table_id=$5,area=$6,notes=coalesce($7,notes),
          chat_read_id=coalesce($8,chat_read_id) where id=$1 and property_id=$2
         returning *,(select code from svc_booking.dining_tables where id=$5) table_code`,
        [
          id,
          propertyId,
          at.toISOString(),
          people,
          table.id,
          table.area,
          b.notes ?? null,
          b.chat_read_id ?? null,
        ],
      )
    ).rows[0];
  });
  const out = bookingPayload(row);
  await broadcast('booking.updated', out, propertyId);
  return out;
}

export async function latestBooking(conversationId: string) {
  const b = (
    await query<any>(
      'select b.*,t.code table_code from svc_booking.table_bookings b left join svc_booking.dining_tables t on t.id=b.table_id where b.conversation_id=$1 order by b.created_at desc limit 1',
      [conversationId],
    )
  ).rows[0];
  return b ? bookingPayload(b) : null;
}
export function bookingPayload(b: any) {
  return {
    id: b.id,
    conversation_id: b.conversation_id,
    code: b.code,
    guest_name: b.guest_name,
    guest_phone: b.guest_phone,
    party_size: b.party_size,
    booked_at: b.booked_at,
    table_code: b.table_code ?? null,
    area: b.area,
    status: b.status,
    notes: b.notes,
    created_at: b.created_at,
  };
}

export async function bookingsForConversation(conversationId: string, limit = 3) {
  return (
    await query<any>(
      'select b.*,t.code table_code from svc_booking.table_bookings b left join svc_booking.dining_tables t on t.id=b.table_id where b.conversation_id=$1 order by b.created_at desc limit $2',
      [conversationId, limit],
    )
  ).rows.map(bookingPayload);
}
// Bàn đang giữ của hội thoại đúng thời điểm này (để không giữ trùng)
export async function bookingAt(conversationId: string, at: string) {
  const r = (
    await query<any>(
      "select b.*,t.code table_code from svc_booking.table_bookings b left join svc_booking.dining_tables t on t.id=b.table_id where b.conversation_id=$1 and b.status='booked' and b.booked_at=$2::timestamptz limit 1",
      [conversationId, at],
    )
  ).rows[0];
  return r ? bookingPayload(r) : null;
}
// Bản chạy thử: xoá đặt bàn lên từ chat khi làm lại demo
export async function deleteChatBookings(propertyId: string) {
  await query('delete from svc_booking.table_bookings where property_id=$1 and conversation_id is not null', [
    propertyId,
  ]);
}
// Danh sách chat: đặt bàn mới nhất của mỗi hội thoại
export async function bookingBadges(conversationIds: string[]) {
  const m = new Map<string, any>();
  if (!conversationIds.length) return m;
  for (const b of (
    await query<any>(
      'select distinct on (conversation_id) conversation_id,code,status,booked_at,party_size from svc_booking.table_bookings where conversation_id=any($1::uuid[]) order by conversation_id,created_at desc',
      [conversationIds],
    )
  ).rows)
    m.set(b.conversation_id, b);
  return m;
}

// Trang Đặt bàn: các lượt đặt có giờ đến trong khoảng thời gian, sớm nhất trước, kèm mã bàn.
export async function listBookings(propertyId: string, from: string, to: string) {
  const start = new Date(from);
  const end = new Date(to);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start)
    throw new FnbError('Khoảng thời gian chưa hợp lệ.');
  if (end.getTime() - start.getTime() > 32 * 24 * 3600 * 1000)
    throw new FnbError('Chỉ xem được tối đa 31 ngày một lần.');
  return (
    await query<any>(
      `select b.id,b.conversation_id,b.code,b.guest_name,b.guest_phone,b.party_size,b.booked_at,b.duration_minutes,
              b.area,b.status,b.notes,b.source,b.created_at,t.code as table_code,t.area as table_area
         from svc_booking.table_bookings b left join svc_booking.dining_tables t on t.id=b.table_id
        where b.property_id=$1 and b.booked_at>=$2 and b.booked_at<$3
        order by b.booked_at asc limit 300`,
      [propertyId, start.toISOString(), end.toISOString()],
    )
  ).rows;
}
