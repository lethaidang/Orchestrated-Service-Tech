-- Demo data; safe to re-run. UUIDs are fixed for convenient local testing.
insert into svc_shop.properties (id,name,slug,address)
values ('10000000-0000-4000-8000-000000000001','HostIA Demo Homestay','hostia-demo-homestay','212B/2B Nguyễn Trãi, Cầu Ông Lãnh, Hồ Chí Minh 700000, Việt Nam')
on conflict (slug) do nothing; -- không ghi đè tên / địa chỉ quán mà migration đã đặt

insert into public.room_types (id,property_id,name,description,max_adults,max_children,pets_allowed,base_price,tags)
values
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Phòng Đôi Tiêu Chuẩn','Phòng ấm cúng cho hai người, gần trung tâm.',2,1,false,650000,array['đôi','tiêu chuẩn','ban công']),
 ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Phòng Gia Đình view đồi','Phòng rộng cho gia đình, cửa sổ nhìn đồi thông.',4,2,false,1100000,array['gia đình','view đồi','rộng']),
 ('20000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','Bungalow có bồn tắm','Bungalow riêng tư với bồn tắm thư giãn.',2,1,true,1500000,array['bungalow','bồn tắm','riêng tư'])
on conflict (id) do update set name=excluded.name,description=excluded.description,max_adults=excluded.max_adults,max_children=excluded.max_children,pets_allowed=excluded.pets_allowed,base_price=excluded.base_price,tags=excluded.tags;

insert into public.rooms (id,room_type_id,code) values
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','D01'),
 ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','D02'),
 ('30000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000002','F01'),
 ('30000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000002','F02'),
 ('30000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000003','B01'),
 ('30000000-0000-4000-8000-000000000006','20000000-0000-4000-8000-000000000003','B02')
on conflict (id) do update set code=excluded.code,is_active=true;

insert into public.rate_calendar (room_type_id,date,price,min_stay,closed)
select rt.id, d::date,
       case when extract(isodow from d) in (5,6) then (rt.base_price * 1.30)::bigint else rt.base_price end,
       1,false
from public.room_types rt
cross join generate_series(current_date, current_date + 59, interval '1 day') as d
where rt.property_id='10000000-0000-4000-8000-000000000001'
on conflict (room_type_id,date) do update set price=excluded.price,min_stay=excluded.min_stay,closed=excluded.closed;

insert into public.services (id,property_id,name,price,unit,is_active) values
 ('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Trang trí kỷ niệm',350000,'lần',true),
 ('40000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Đưa đón sân bay',500000,'chuyến',true),
 ('40000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','Thuê xe máy',180000,'ngày',true)
on conflict (id) do update set name=excluded.name,price=excluded.price,unit=excluded.unit,is_active=excluded.is_active;
