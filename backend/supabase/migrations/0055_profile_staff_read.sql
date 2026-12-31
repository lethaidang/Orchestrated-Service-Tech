-- Ô tên / SĐT / địa chỉ lễ tân tự gõ: nhớ tin nhắn cuối lúc gõ ({"phone": 123}). Bấm "✦ Tích hợp" mà khách đưa thông tin
-- khác trong tin SAU mốc đó thì ô đổi theo khách; tin cũ hơn thì không đè chữ lễ tân.
alter table svc_customer.guest_profiles add column if not exists staff_read jsonb not null default '{}'::jsonb;
update svc_customer.guest_profiles p
   set staff_read=jsonb_build_object('full_name',m.id,'phone',m.id,'address',m.id)
  from (select conversation_id,max(id) id from svc_inbox.messages group by conversation_id) m
 where m.conversation_id=p.conversation_id and p.filled_by::text like '%staff%';
