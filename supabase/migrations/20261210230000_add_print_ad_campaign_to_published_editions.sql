-- Stores the commercial print campaign selected for each published edition.
-- published_ad_campaigns is a view, so this column intentionally has no FK.
alter table public.published_editions
  add column if not exists ad_campaign_id uuid;

create index if not exists published_editions_ad_campaign_id_idx
  on public.published_editions(ad_campaign_id);
