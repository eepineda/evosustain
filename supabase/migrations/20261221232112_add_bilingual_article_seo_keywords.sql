alter table public.articles
  add column if not exists seo_keyword text,
  add column if not exists seo_keywords text,
  add column if not exists seo_keyword_en text,
  add column if not exists seo_keywords_en text;

comment on column public.articles.seo_keyword is 'Primary Spanish SEO search phrase for the article.';
comment on column public.articles.seo_keywords is 'Secondary Spanish SEO phrases, comma-separated.';
comment on column public.articles.seo_keyword_en is 'Primary English SEO search phrase for the article.';
comment on column public.articles.seo_keywords_en is 'Secondary English SEO phrases, comma-separated.';
