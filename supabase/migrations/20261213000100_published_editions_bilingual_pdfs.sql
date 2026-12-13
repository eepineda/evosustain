alter table public.published_editions
  add column if not exists pdf_path_en text;
