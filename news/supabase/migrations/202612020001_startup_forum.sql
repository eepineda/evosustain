-- EVOFORD STARTUPS Forum: schema and row-level access rules.
create table if not exists public.startup_forum_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null check (char_length(btrim(author_name)) between 2 and 80),
  category text not null check (category in ('introductions','partners','funding','business','questions','experiences')),
  title text not null check (char_length(btrim(title)) between 8 and 180),
  body text not null check (char_length(btrim(body)) between 20 and 5000),
  language text not null default 'es' check (language in ('es','en')),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists startup_forum_topics_public_idx on public.startup_forum_topics(status, created_at desc);
create index if not exists startup_forum_topics_user_idx on public.startup_forum_topics(user_id, created_at desc);
create table if not exists public.startup_forum_replies (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.startup_forum_topics(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null check (char_length(btrim(author_name)) between 2 and 80),
  body text not null check (char_length(btrim(body)) between 3 and 3000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);
create index if not exists startup_forum_replies_public_idx on public.startup_forum_replies(topic_id, created_at asc) where status='approved';
create index if not exists startup_forum_replies_user_idx on public.startup_forum_replies(user_id, created_at desc);
alter table public.startup_forum_topics enable row level security;
alter table public.startup_forum_replies enable row level security;
create policy "Public reads approved startup forum topics" on public.startup_forum_topics for select to anon, authenticated using (status='approved');
create policy "Signed-in users create startup forum topics" on public.startup_forum_topics for insert to authenticated with check (auth.uid()=user_id and status='pending');
create policy "Authors read own startup forum topics" on public.startup_forum_topics for select to authenticated using (auth.uid()=user_id);
create policy "Editorial team manages startup forum topics" on public.startup_forum_topics for all to authenticated using ((auth.jwt()->>'email')='eepinedacarrasco@gmail.com') with check ((auth.jwt()->>'email')='eepinedacarrasco@gmail.com');
create policy "Public reads approved startup forum replies" on public.startup_forum_replies for select to anon, authenticated using (status='approved' and exists(select 1 from public.startup_forum_topics t where t.id=topic_id and t.status='approved'));
create policy "Signed-in users create startup forum replies" on public.startup_forum_replies for insert to authenticated with check (auth.uid()=user_id and status='pending' and exists(select 1 from public.startup_forum_topics t where t.id=topic_id and t.status='approved'));
create policy "Authors read own startup forum replies" on public.startup_forum_replies for select to authenticated using (auth.uid()=user_id);
create policy "Editorial team manages startup forum replies" on public.startup_forum_replies for all to authenticated using ((auth.jwt()->>'email')='eepinedacarrasco@gmail.com') with check ((auth.jwt()->>'email')='eepinedacarrasco@gmail.com');
revoke all on public.startup_forum_topics, public.startup_forum_replies from anon, authenticated;
grant select on public.startup_forum_topics, public.startup_forum_replies to anon;
grant select, insert, update, delete on public.startup_forum_topics, public.startup_forum_replies to authenticated;
