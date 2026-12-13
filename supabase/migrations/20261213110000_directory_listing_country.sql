alter table public.directory_listings add column if not exists country text;
alter table public.directory_submissions add column if not exists country text;