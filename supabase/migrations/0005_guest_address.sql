-- Add guest address field to guest_profiles
alter table public.guest_profiles add column if not exists address text;
