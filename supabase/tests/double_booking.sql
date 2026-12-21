-- Run after 0001_init.sql. Raises an error if any expected behavior fails.
begin;
insert into svc_shop.properties (id,name,slug,address) values
 ('90000000-0000-4000-8000-000000000001','Test Property','test-double-booking','Test address');
insert into public.room_types (id,property_id,name,max_adults,base_price) values
 ('90000000-0000-4000-8000-000000000002','90000000-0000-4000-8000-000000000001','Test Room',2,100000);
insert into public.rooms (id,room_type_id,code) values
 ('90000000-0000-4000-8000-000000000003','90000000-0000-4000-8000-000000000002','T01');
insert into public.reservations (id,property_id,code,source,status,check_in,check_out,adults,subtotal,discount,total,hold_expires_at) values
 ('90000000-0000-4000-8000-000000000010','90000000-0000-4000-8000-000000000001','TEST-A','staff','confirmed',current_date+10,current_date+12,2,200000,0,200000,null),
 ('90000000-0000-4000-8000-000000000011','90000000-0000-4000-8000-000000000001','TEST-B','staff','confirmed',current_date+11,current_date+13,2,200000,0,200000,null),
 ('90000000-0000-4000-8000-000000000012','90000000-0000-4000-8000-000000000001','TEST-C','staff','confirmed',current_date+12,current_date+14,2,200000,0,200000,null),
 ('90000000-0000-4000-8000-000000000013','90000000-0000-4000-8000-000000000001','TEST-HOLD','staff','pending_payment',current_date+20,current_date+22,2,200000,0,200000,now()-interval '1 minute');
insert into public.reservation_rooms (reservation_id,room_id,stay,price_total) values
 ('90000000-0000-4000-8000-000000000010','90000000-0000-4000-8000-000000000003',daterange(current_date+10,current_date+12,'[)'),200000);

do $$ begin
  begin
    insert into public.reservation_rooms (reservation_id,room_id,stay,price_total) values
     ('90000000-0000-4000-8000-000000000011','90000000-0000-4000-8000-000000000003',daterange(current_date+11,current_date+13,'[)'),200000);
    raise exception 'FAIL: overlapping active reservation was accepted';
  exception when exclusion_violation then null;
  end;
end $$;

insert into public.reservation_rooms (reservation_id,room_id,stay,price_total) values
 ('90000000-0000-4000-8000-000000000012','90000000-0000-4000-8000-000000000003',daterange(current_date+12,current_date+14,'[)'),200000);

insert into public.reservation_rooms (reservation_id,room_id,stay,price_total) values
 ('90000000-0000-4000-8000-000000000013','90000000-0000-4000-8000-000000000003',daterange(current_date+20,current_date+22,'[)'),200000);
do $$ declare n integer; begin
  n := public.expire_holds();
  if n < 1 then raise exception 'FAIL: expire_holds() did not expire the hold'; end if;
  if (select active from public.reservation_rooms where reservation_id='90000000-0000-4000-8000-000000000013') then
    raise exception 'FAIL: expired hold still claims room';
  end if;
end $$;
-- Reuse the freed dates/room to demonstrate expiry released the exclusion claim.
insert into public.reservation_rooms (reservation_id,room_id,stay,price_total) values
 ('90000000-0000-4000-8000-000000000011','90000000-0000-4000-8000-000000000003',daterange(current_date+20,current_date+22,'[)'),200000);
rollback;
\echo 'PASS: overlap rejected; back-to-back allowed; expired hold released room'
