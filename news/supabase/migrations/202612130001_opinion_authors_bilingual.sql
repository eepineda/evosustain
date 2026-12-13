-- Store editorial author profiles in both publication languages.
alter table public.opinion_authors
  add column if not exists profession_en text,
  add column if not exists bio_en text
    check (bio_en is null or char_length(bio_en) <= 500);
