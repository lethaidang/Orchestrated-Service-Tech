-- Chặn hai lượt đặt bàn trùng giờ trên CÙNG một bàn ngay trong DB (hai khách bấm giữ bàn cùng lúc chỉ một người được).
-- Chỉ tính lượt còn hiệu lực (booked, seated). Khoảng thời gian = [giờ đến, giờ đến + duration_minutes).
create extension if not exists btree_gist;

-- Khoảng giờ của một lượt đặt. Cộng theo phút không phụ thuộc múi giờ nên khai báo immutable được (bắt buộc để dùng trong ràng buộc).
create or replace function svc_booking.booking_span(p_at timestamptz, p_minutes integer) returns tstzrange
language sql immutable as $$ select tstzrange(p_at, p_at + p_minutes * interval '1 minute') $$;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'table_bookings_no_overlap') then
    alter table svc_booking.table_bookings
      add constraint table_bookings_no_overlap exclude using gist (
        table_id with =,
        svc_booking.booking_span(booked_at, duration_minutes) with &&
      ) where (table_id is not null and status in ('booked', 'seated'));
  end if;
exception when exclusion_violation then
  -- Dữ liệu cũ đã có lượt trùng: không tự sửa đơn của khách; web vẫn chạy, nhân viên xử lý lượt trùng rồi chạy lại migration.
  raise notice 'Bỏ qua chặn đặt trùng bàn: đã có lượt trùng giờ trong dữ liệu cũ.';
end $$;
