create table if not exists public.published_editions (
  id uuid primary key default gen_random_uuid(),
  issue_number text not null unique,
  slug text not null unique,
  title text not null,
  edition_type text not null default 'weekly' check (edition_type in ('weekly','special')),
  description text,
  cover_image_path text,
  pdf_path text not null,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  published_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint published_editions_publication_date_check check (status <> 'published' or published_at is not null)
);

create index if not exists published_editions_publication_idx
  on public.published_editions (status, published_at desc);

alter table public.published_editions enable row level security;
revoke all on public.published_editions from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('weekly-editions', 'weekly-editions', false, 26214400, array['application/pdf']::text[])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
