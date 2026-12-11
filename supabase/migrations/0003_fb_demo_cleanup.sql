-- Complete F&B migration for existing databases containing legacy homestay room types or demo conversations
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

  -- Replace any remaining legacy homestay room types & rooms
  if exists (
    select 1 from public.room_types
     where property_id = v_prop
       and (name ilike 'Phòng Đôi%' or name ilike 'Phòng Gia Đình%' or name ilike 'Bungalow%')
  ) then
    update public.guest_profiles set room_type_id = null where property_id = v_prop;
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

  -- Replace any remaining legacy homestay demo conversations with F&B dining conversations
  if exists (
    select 1 from public.conversations
     where property_id = v_prop
       and external_user_id in (
         'demo-messenger-minhanh', 'demo-instagram-linh', 'demo-zalo-quynh',
         'demo-msg-an', 'demo-zl-minh', 'demo-ig-lan'
       )
  ) then
    delete from public.conversations
     where property_id = v_prop
       and external_user_id in (
         'demo-messenger-minhanh', 'demo-instagram-linh', 'demo-zalo-quynh',
         'demo-msg-an', 'demo-zl-minh', 'demo-ig-lan'
       );

    insert into public.conversations(property_id, channel, external_user_id, guest_display_name, mode, last_message_preview, unread_count, last_message_at)
    values (v_prop, 'messenger', 'demo-fnb-minhanh', 'Minh Anh', 'ai', 'Tối nay 19:00 nhà hàng còn bàn sân vườn cho 4 người không ạ?', 1, now() - interval '3 minutes')
    on conflict (property_id, channel, external_user_id) do nothing
    returning id into v_conv1;

    if v_conv1 is not null then
      insert into public.messages(conversation_id, role, content, direction, delivery_status, sender_name, created_at) values
        (v_conv1, 'guest', 'Tối nay 19:00 nhà hàng còn bàn sân vườn cho 4 người không ạ?', 'in', 'delivered', 'Minh Anh', now() - interval '3 minutes');
    end if;

    insert into public.conversations(property_id, channel, external_user_id, guest_display_name, mode, last_message_preview, unread_count, last_message_at)
    values (v_prop, 'zalo', 'demo-fnb-tuankiet', 'Tuấn Kiệt', 'ai', 'Mình muốn đặt phòng VIP cho 10 người tối thứ 7 lúc 18:30, có trang trí sinh nhật giúp mình nhé.', 1, now() - interval '14 minutes')
    on conflict (property_id, channel, external_user_id) do nothing
    returning id into v_conv2;

    if v_conv2 is not null then
      insert into public.messages(conversation_id, role, content, direction, delivery_status, sender_name, created_at) values
        (v_conv2, 'guest', 'Mình muốn đặt phòng VIP cho 10 người tối thứ 7 lúc 18:30, có trang trí sinh nhật giúp mình nhé.', 'in', 'delivered', 'Tuấn Kiệt', now() - interval '14 minutes');
    end if;

    insert into public.conversations(property_id, channel, external_user_id, guest_display_name, mode, last_message_preview, unread_count, last_message_at)
    values (v_prop, 'instagram', 'demo-fnb-thaovy', 'Thảo Vy', 'ai', 'Dạ bên mình có Set Menu Bò Wagyu & Rượu Vang 1.290.000đ/set và Set Chay Thực Dưỡng 320.000đ/phần ạ!', 0, now() - interval '42 minutes')
    on conflict (property_id, channel, external_user_id) do nothing
    returning id into v_conv3;

    if v_conv3 is not null then
      insert into public.messages(conversation_id, role, content, direction, delivery_status, sender_name, created_at) values
        (v_conv3, 'guest', 'Bếp Mộc có set menu bò Wagyu với món chay cho bạn mình không ạ?', 'in', 'delivered', 'Thảo Vy', now() - interval '44 minutes'),
        (v_conv3, 'ai', 'Dạ bên mình có Set Menu Bò Wagyu & Rượu Vang 1.290.000đ/set (2 người) và Set Chay Thực Dưỡng Cao Cấp 320.000đ/phần ạ! Chị Vy định ghé dùng bữa vào ngày giờ nào để em kiểm tra bàn đẹp nhé?', 'out', 'sent', null, now() - interval '42 minutes');
    end if;
  end if;
end $$;
