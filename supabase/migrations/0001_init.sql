-- Core HostIA / ChatOST database schema (consolidated & compatible with PGlite & Postgres)
create extension if not exists pgcrypto;

create table if not exists public.properties (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  address text,
  timezone text not null default 'Asia/Ho_Chi_Minh',
  currency text not null default 'VND',
  check_in_time time not null default '14:00:00',
  check_out_time time not null default '12:00:00',
  hold_minutes integer not null default 30,
  max_discount_pct integer not null default 0,
  deposit_pct integer not null default 30,
  bank_bin text,
  bank_name text,
  bank_account text,
  bank_holder text,
  public_api_key text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.room_types (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  name text not null,
  description text,
  max_adults integer not null default 2,
  max_children integer not null default 1,
  base_price numeric not null,
  tags text[] not null default '{}',
  pets_allowed boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  room_type_id uuid not null references public.room_types(id) on delete cascade,
  code text not null,
  status text not null default 'active',
  is_active boolean not null default true
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  name text not null,
  price numeric not null,
  unit text,
  is_active boolean not null default true
);

create table if not exists public.channel_accounts (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  channel text not null,
  external_account_id text not null,
  display_name text,
  access_token text,
  app_secret text,
  verify_token text,
  status text not null default 'active',
  created_at timestamptz not null default now()
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  channel text not null,
  channel_account_id uuid references public.channel_accounts(id) on delete set null,
  external_user_id text not null,
  guest_display_name text,
  guest_avatar_url text,
  mode text not null default 'ai',
  is_pinned boolean not null default false,
  last_message_preview text,
  unread_count integer not null default 0,
  last_read_at timestamptz,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  unique (property_id, channel, external_user_id)
);

create table if not exists public.messages (
  id bigserial primary key,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  role text not null,
  content text not null default '',
  translation_vi text,
  direction text not null default 'out',
  external_message_id text,
  delivery_status text not null default 'sent',
  error text,
  attachments jsonb not null default '[]'::jsonb,
  sender_name text,
  reply_to_message_id bigint,
  tool_name text,
  tool_payload jsonb,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_messages_ext_unique
  on public.messages(conversation_id, external_message_id)
  where external_message_id is not null;

create table if not exists public.reservations (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  code text not null unique,
  source text not null default 'ai_chat',
  status text not null default 'pending_payment',
  check_in date not null,
  check_out date not null,
  adults integer not null default 1,
  children integer not null default 0,
  guest_name text,
  guest_phone text,
  total numeric not null default 0,
  hold_expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.reservation_rooms (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations(id) on delete cascade,
  room_id uuid not null references public.rooms(id) on delete cascade,
  nightly_rate numeric not null default 0
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  reservation_id uuid not null references public.reservations(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  provider text not null default 'vietqr',
  order_code bigint unique,
  amount numeric not null,
  deposit_pct integer not null default 30,
  description text not null,
  qr_data_url text,
  checkout_url text,
  image_url text,
  status text not null default 'pending',
  bank jsonb,
  paid_at timestamptz,
  deposit_sending_at timestamptz,
  deposit_sent_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.guest_profiles (
  conversation_id uuid primary key references public.conversations(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  full_name text,
  phone text,
  country text,
  id_type text,
  id_front_file_id uuid,
  id_back_file_id uuid,
  id_consent_at timestamptz,
  filled_by jsonb not null default '{}'::jsonb,
  check_in_date date,
  check_out_date date,
  room_type_id uuid,
  adults integer,
  updated_at timestamptz not null default now()
);

create table if not exists public.guest_companions (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  idx integer not null,
  id_type text not null default 'cccd',
  id_front_file_id uuid,
  id_back_file_id uuid,
  updated_at timestamptz not null default now(),
  unique (conversation_id, idx)
);

create table if not exists public.private_files (
  id uuid primary key,
  property_id uuid not null references public.properties(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete cascade,
  kind text not null,
  mime text not null,
  bytes integer not null,
  storage_path text not null,
  sha256 text not null,
  delete_after timestamptz not null default (now() + interval '30 days'),
  created_at timestamptz not null default now()
);

create table if not exists public.media_files (
  id uuid primary key,
  property_id uuid not null references public.properties(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  original_filename text not null,
  mime text not null,
  byte_size bigint not null,
  storage_path text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.agreements (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  reservation_id uuid references public.reservations(id) on delete set null,
  token text not null unique,
  status text not null default 'draft',
  snapshot jsonb not null default '{}'::jsonb,
  html text not null,
  html_sha256 text not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.conversation_summaries (
  conversation_id uuid primary key references public.conversations(id) on delete cascade,
  headline text,
  intent text,
  details jsonb not null default '[]'::jsonb,
  questions jsonb not null default '[]'::jsonb,
  concerns jsonb not null default '[]'::jsonb,
  next_action text,
  sentiment text,
  source text,
  updated_at timestamptz not null default now()
);

create table if not exists public.open_questions (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete cascade,
  question text not null,
  topic text not null,
  status text not null default 'open',
  answer text,
  answered_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.kb_chunks (
  id bigserial primary key,
  property_id uuid not null references public.properties(id) on delete cascade,
  source text not null,
  content text not null,
  embedding double precision[],
  created_at timestamptz not null default now()
);

create table if not exists public.review_pairs (
  id bigserial primary key,
  property_id uuid not null references public.properties(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  guest_message_id bigint,
  guest_text text not null default '',
  ai_draft text not null default '',
  staff_text text not null default '',
  edited boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.expire_holds() returns integer language plpgsql as $$
declare
  n integer;
begin
  update public.reservations
     set status = 'expired'
   where status = 'pending_payment'
     and hold_expires_at is not null
     and hold_expires_at < now();
  get diagnostics n = row_count;
  return n;
end;
$$;
