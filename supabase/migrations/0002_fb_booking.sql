-- F&B Restaurant Table Booking schema extension & demo data migration
alter table public.guest_profiles add column if not exists dining_time text;
alter table public.guest_profiles add column if not exists special_requests text;
alter table public.reservations add column if not exists dining_time text;
alter table public.reservations add column if not exists special_requests text;

do $$
declare
  v_prop uuid;
  v_rt_indoor uuid;
  v_rt_garden uuid;
  v_rt_bar uuid;
  v_rt_vip uuid;
  v_conv1 uuid;
  v_conv2 uuid;
  v_conv3 uuid;
begin
  select id into v_prop from public.properties where slug = 'hostia-demo-homestay' limit 1;
  if v_prop is null then
    return;
  end if;

  -- Upgrade existing demo property to F&B Restaurant
  update public.properties
     set name = 'Bếp Mộc Bistro & Grill',
         address = '48 Nguyễn Du, Quận 1, TP. Hồ Chí Minh',
         check_in_time = '10:30:00',
         check_out_time = '22:30:00',
         hold_minutes = 30,
         deposit_pct = 30,
         bank_bin = '970436',
         bank_name = 'Vietcombank',
         bank_account = '0123456789',
         bank_holder = 'BEP MOC BISTRO GRILL'
   where id = v_prop;

  -- Replace legacy homestay room types & rooms if still present
  if exists (select 1 from public.room_types where property_id = v_prop and name in ('Phòng Đôi', 'Phòng Gia Đình', 'Bungalow View Đồi')) then
    delete from public.rooms where property_id = v_prop;
    delete from public.room_types where property_id = v_prop;

    insert into public.room_types(property_id, name, description, max_adults, max_children, base_price, tags, pets_allowed)
    values (v_prop, 'Bàn Trong Nhà (Sảnh Chính)', 'Không gian máy lạnh ấm cúng, ánh sáng dịu nhẹ, phù hợp cặp đôi và gia đình nhỏ.', 6, 4, 500000, array['trong nha','may lanh','yen tinh','gia dinh','cua so'], false)
    returning id into v_rt_indoor;

    insert into public.room_types(property_id, name, description, max_adults, max_children, base_price, tags, pets_allowed)
    values (v_prop, 'Bàn Sân Vườn (Ngoài Trời)', 'Sân vườn nhiều cây xanh thoáng mát, đèn vàng lãng mạn buổi tối, chào đón thú cưng.', 8, 4, 600000, array['san vuon','ngoai troi','thoang mat','hen ho','thu cung'], true)
    returning id into v_rt_garden;

    insert into public.room_types(property_id, name, description, max_adults, max_children, base_price, tags, pets_allowed)
    values (v_prop, 'Quầy Bar & Chef''s Table', 'Ngồi trực tiếp cạnh bếp mở xem đầu bếp nướng steak & thưởng thức rượu vang tuyển chọn.', 4, 0, 1000000, array['quay bar','chefs table','hen ho','ruou vang','steak'], false)
    returning id into v_rt_bar;

    insert into public.room_types(property_id, name, description, max_adults, max_children, base_price, tags, pets_allowed)
    values (v_prop, 'Phòng VIP Riêng Tư', 'Phòng riêng cách âm, có màn chiếu & loa nhẹ, lý tưởng cho tiệc sinh nhật, tiếp khách, họp mặt.', 16, 6, 2500000, array['vip','rieng tu','sinh nhat','tiec','cong ty','gia dinh'], false)
    returning id into v_rt_vip;

    insert into public.rooms(property_id, room_type_id, code) values
      (v_prop, v_rt_indoor, 'T01'),
      (v_prop, v_rt_indoor, 'T02'),
      (v_prop, v_rt_indoor, 'T03'),
      (v_prop, v_rt_garden, 'G01'),
      (v_prop, v_rt_garden, 'G02'),
      (v_prop, v_rt_bar, 'BAR01'),
      (v_prop, v_rt_bar, 'BAR02'),
      (v_prop, v_rt_vip, 'VIP01'),
      (v_prop, v_rt_vip, 'VIP02');
  end if;

  -- Replace legacy homestay services with F&B set menus & dining packages
  if exists (select 1 from public.services where property_id = v_prop and name in ('Đưa đón sân bay', 'Thuê xe máy', 'Ăn sáng tại phòng')) then
    delete from public.services where property_id = v_prop;
    insert into public.services(property_id, name, price, unit) values
      (v_prop, 'Set Menu Hải Sản Đặc Biệt (2 người)', 890000, 'set'),
      (v_prop, 'Set Menu Bò Wagyu & Rượu Vang (2 người)', 1290000, 'set'),
      (v_prop, 'Gói Trang Trí Bàn Sinh Nhật / Kỷ Niệm', 350000, 'bàn'),
      (v_prop, 'Combo Tiệc Nhóm 6-8 Người (8 món)', 2450000, 'combo'),
      (v_prop, 'Set Chay Thực Dưỡng Cao Cấp', 320000, 'phần');
  end if;

  -- Refresh legacy demo homestay conversations into F&B dining conversations
  if exists (select 1 from public.conversations where property_id = v_prop and external_user_id in ('demo-msg-an', 'demo-zl-minh', 'demo-ig-lan')) then
    delete from public.conversations where property_id = v_prop and external_user_id in ('demo-msg-an', 'demo-zl-minh', 'demo-ig-lan');

    insert into public.conversations(property_id, channel, external_user_id, guest_display_name, mode, last_message_preview, unread_count, last_message_at)
    values (v_prop, 'messenger', 'demo-fnb-minhanh', 'Minh Anh', 'ai', 'Tối nay 19:00 nhà hàng còn bàn sân vườn cho 4 người không ạ?', 1, now() - interval '3 minutes')
    returning id into v_conv1;

    insert into public.messages(conversation_id, role, content, direction, delivery_status, sender_name, created_at) values
      (v_conv1, 'guest', 'Tối nay 19:00 nhà hàng còn bàn sân vườn cho 4 người không ạ?', 'in', 'delivered', 'Minh Anh', now() - interval '3 minutes');

    insert into public.conversations(property_id, channel, external_user_id, guest_display_name, mode, last_message_preview, unread_count, last_message_at)
    values (v_prop, 'zalo', 'demo-fnb-tuankiet', 'Tuấn Kiệt', 'ai', 'Mình muốn đặt phòng VIP cho 10 người tối thứ 7 lúc 18:30, có trang trí sinh nhật giúp mình nhé.', 1, now() - interval '14 minutes')
    returning id into v_conv2;

    insert into public.messages(conversation_id, role, content, direction, delivery_status, sender_name, created_at) values
      (v_conv2, 'guest', 'Mình muốn đặt phòng VIP cho 10 người tối thứ 7 lúc 18:30, có trang trí sinh nhật giúp mình nhé.', 'in', 'delivered', 'Tuấn Kiệt', now() - interval '14 minutes');

    insert into public.conversations(property_id, channel, external_user_id, guest_display_name, mode, last_message_preview, unread_count, last_message_at)
    values (v_prop, 'instagram', 'demo-fnb-thaovy', 'Thảo Vy', 'ai', 'Dạ bên mình có Set Menu Bò Wagyu & Rượu Vang 1.290.000đ/set và Set Chay Thực Dưỡng 320.000đ/phần ạ!', 0, now() - interval '42 minutes')
    returning id into v_conv3;

    insert into public.messages(conversation_id, role, content, direction, delivery_status, sender_name, created_at) values
      (v_conv3, 'guest', 'Bếp Mộc có set menu bò Wagyu với món chay cho bạn mình không ạ?', 'in', 'delivered', 'Thảo Vy', now() - interval '44 minutes'),
      (v_conv3, 'ai', 'Dạ bên mình có Set Menu Bò Wagyu & Rượu Vang 1.290.000đ/set (2 người) và Set Chay Thực Dưỡng Cao Cấp 320.000đ/phần ạ! Chị Vy định ghé dùng bữa vào ngày giờ nào để em kiểm tra bàn đẹp nhé?', 'out', 'sent', null, now() - interval '42 minutes');
  end if;
end $$;
