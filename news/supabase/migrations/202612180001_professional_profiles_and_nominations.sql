create table if not exists public.professional_profiles (
 id uuid primary key default gen_random_uuid(),
 full_name text not null check(char_length(btrim(full_name)) between 2 and 140),
 slug text not null unique, professional_title text not null default '', sector text not null default '',
 location text not null default '', short_bio text not null default '', biography text not null default '',
 education text not null default '', career text not null default '', achievements text not null default '',
 community_work text not null default '', photo_url text, photo_alt text, featured boolean not null default false,
 status text not null default 'draft' check(status in ('draft','published','archived')),
 published_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists professional_profiles_public_idx on public.professional_profiles(status,featured desc,full_name);
alter table public.professional_profiles enable row level security;
create policy "Public reads published professional profiles" on public.professional_profiles for select to anon,authenticated using(status='published');
create policy "Editorial admin manages professional profiles" on public.professional_profiles for all to authenticated using(lower(coalesce(auth.jwt()->>'email',''))='eepinedacarrasco@gmail.com') with check(lower(coalesce(auth.jwt()->>'email',''))='eepinedacarrasco@gmail.com');
grant select on public.professional_profiles to anon,authenticated;
grant insert,update,delete on public.professional_profiles to authenticated;

create table if not exists public.professional_profile_submissions (
 id uuid primary key default gen_random_uuid(),
 contact_name text not null check(char_length(btrim(contact_name)) between 2 and 120),
 contact_email text not null check(char_length(btrim(contact_email)) between 5 and 254),
 person_name text not null check(char_length(btrim(person_name)) between 2 and 140),
 professional_title text not null default '', sector text not null default '', location text not null default '',
 short_bio text not null check(char_length(btrim(short_bio)) between 20 and 500),
 achievements text not null default '', photo_url text, photo_permission boolean not null default false,
 contact_permission boolean not null default true, status text not null default 'received'
 check(status in ('received','reviewing','accepted','rejected')), created_at timestamptz not null default now()
);
create index if not exists professional_profile_submissions_status_idx on public.professional_profile_submissions(status,created_at desc);
alter table public.professional_profile_submissions enable row level security;
create policy "Public can submit professional nominations" on public.professional_profile_submissions for insert to anon,authenticated with check(contact_permission=true and char_length(btrim(short_bio)) between 20 and 500);
create policy "Editorial admin manages professional nominations" on public.professional_profile_submissions for all to authenticated using(lower(coalesce(auth.jwt()->>'email',''))='eepinedacarrasco@gmail.com') with check(lower(coalesce(auth.jwt()->>'email',''))='eepinedacarrasco@gmail.com');
grant insert on public.professional_profile_submissions to anon,authenticated;
grant select,update,delete on public.professional_profile_submissions to authenticated;