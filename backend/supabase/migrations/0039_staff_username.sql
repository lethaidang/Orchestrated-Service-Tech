-- Tên đăng nhập (user) cho nhân viên: đăng nhập bằng user + mật khẩu (email vẫn dùng được).
-- Tên lấy từ phần trước @ của email: chỉ giữ chữ thường, số, . _ - ; tối đa 80 ký tự.
-- Trùng tên thì thêm -2, -3… (cắt bớt phần đầu để cả tên vẫn ≤ 80 ký tự). Không phân biệt hoa thường.
-- Thêm nhân viên mới không ghi username thì trigger tự đặt theo cùng quy tắc.
alter table svc_auth.staff_users add column if not exists username text;

create or replace function svc_auth.make_username(p_wanted text, p_id uuid) returns text
language plpgsql as $$
declare
  base text := left(coalesce(nullif(regexp_replace(lower(coalesce(p_wanted, '')), '[^a-z0-9._-]', '', 'g'), ''), 'user'), 80);
  candidate text := base;
  i int := 1;
begin
  while exists (
    select 1 from svc_auth.staff_users where lower(username) = lower(candidate) and id is distinct from p_id
  ) loop
    i := i + 1;
    candidate := left(base, 80 - length('-' || i)) || '-' || i;
  end loop;
  return candidate;
end $$;

do $$
declare
  r record;
begin
  for r in select id, email from svc_auth.staff_users where username is null order by created_at, id loop
    update svc_auth.staff_users set username = svc_auth.make_username(split_part(r.email, '@', 1), r.id) where id = r.id;
  end loop;
end $$;

create or replace function svc_auth.staff_users_username() returns trigger
language plpgsql as $$
begin
  if new.username is null or btrim(new.username) = '' then
    new.username := svc_auth.make_username(split_part(new.email, '@', 1), new.id);
  elsif char_length(new.username) > 80 or exists (
    select 1 from svc_auth.staff_users where lower(username) = lower(new.username) and id is distinct from new.id
  ) then
    new.username := svc_auth.make_username(new.username, new.id); -- quá dài / trùng → tên gần nhất còn trống
  end if;
  return new;
end $$;
drop trigger if exists staff_users_username on svc_auth.staff_users;
create trigger staff_users_username before insert or update of username, email on svc_auth.staff_users
  for each row execute function svc_auth.staff_users_username();

alter table svc_auth.staff_users alter column username set not null;
create unique index if not exists staff_users_username_key on svc_auth.staff_users (lower(username));
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'staff_users_username_len') then
    alter table svc_auth.staff_users
      add constraint staff_users_username_len check (char_length(username) between 1 and 80);
  end if;
end $$;
