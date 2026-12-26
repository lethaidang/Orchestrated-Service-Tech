-- Màu quán và luật riêng cho AI, chủ quán chỉnh trong trang Cài đặt quán.
-- theme: bộ màu áp cho hộp thư nhân viên và khung chat khách.
-- ai_rules: việc AI được làm (nhận đơn, giữ bàn, báo phí ship), câu chào, giọng, luật thêm của chủ quán.
-- Luật an toàn (không giảm giá, không bịa) nằm trong code, chủ quán không tắt được.
alter table svc_shop.properties add column if not exists theme text not null default 'logo';
alter table svc_shop.properties add column if not exists ai_rules jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'properties_theme_check') then
    alter table svc_shop.properties
      add constraint properties_theme_check check (theme in ('logo', 'cam', 'la', 'ngoc'));
  end if;
end $$;
