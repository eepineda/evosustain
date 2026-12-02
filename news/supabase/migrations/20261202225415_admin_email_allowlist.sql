-- Align database-side editorial permissions with the two accounts already
-- authorised by news/admin/admin-auth.js and the print-edition function.
-- Public submission, reader, and author policies remain unchanged.

create or replace function public.is_evoford_admin()
returns boolean
language sql
stable
as $$
  select lower(coalesce((select auth.jwt() ->> 'email'), '')) in (
    'eepinedacarrasco@gmail.com',
    'speepineda@gmail.com'
  );
$$;

revoke all on function public.is_evoford_admin() from public;
grant execute on function public.is_evoford_admin() to authenticated;

-- RSS editorial inbox and feed sources
drop policy if exists "Admin manages imported items" on public.imported_items;
drop policy if exists "Editors can manage imported items" on public.imported_items;
create policy "Editors can manage imported items"
  on public.imported_items for all to authenticated
  using ((select public.is_evoford_admin()))
  with check ((select public.is_evoford_admin()));

drop policy if exists "Admin manages RSS sources" on public.rss_sources;
create policy "Admin manages RSS sources"
  on public.rss_sources for all to authenticated
  using ((select public.is_evoford_admin()))
  with check ((select public.is_evoford_admin()));

-- Comment moderation dictionary
drop policy if exists "Admin manages comment blocklist" on public.comment_blocklist;
create policy "Admin manages comment blocklist"
  on public.comment_blocklist for all to authenticated
  using ((select public.is_evoford_admin()))
  with check ((select public.is_evoford_admin()));

-- Opinion author profiles
drop policy if exists "Evoford admin can manage opinion authors" on public.opinion_authors;
create policy "Evoford admin can manage opinion authors"
  on public.opinion_authors for all to authenticated
  using ((select public.is_evoford_admin()))
  with check ((select public.is_evoford_admin()));

-- Articles and editorial submissions
drop policy if exists "Admin manages articles" on public.articles;
create policy "Admin manages articles"
  on public.articles for all to authenticated
  using ((select public.is_evoford_admin()))
  with check ((select public.is_evoford_admin()));

drop policy if exists "Evoford editor can read submissions" on public.article_submissions;
create policy "Evoford editor can read submissions"
  on public.article_submissions for select to authenticated
  using ((select public.is_evoford_admin()));

drop policy if exists "Evoford editor can update submissions" on public.article_submissions;
create policy "Evoford editor can update submissions"
  on public.article_submissions for update to authenticated
  using ((select public.is_evoford_admin()))
  with check ((select public.is_evoford_admin()));

drop policy if exists "Admin deletes article submissions" on public.article_submissions;
create policy "Admin deletes article submissions"
  on public.article_submissions for delete to authenticated
  using ((select public.is_evoford_admin()));

-- Dominican directory listings and submissions
drop policy if exists "Admin manages directory listings" on public.directory_listings;
create policy "Admin manages directory listings"
  on public.directory_listings for all to authenticated
  using ((select public.is_evoford_admin()))
  with check ((select public.is_evoford_admin()));

drop policy if exists "Admin manages directory submissions" on public.directory_submissions;
create policy "Admin manages directory submissions"
  on public.directory_submissions for all to authenticated
  using ((select public.is_evoford_admin()))
  with check ((select public.is_evoford_admin()));

-- Course enquiries
drop policy if exists "Evoford editor can read course enquiries" on public.course_enquiries;
create policy "Evoford editor can read course enquiries"
  on public.course_enquiries for select to authenticated
  using ((select public.is_evoford_admin()));

drop policy if exists "Evoford editor can update course enquiries" on public.course_enquiries;
create policy "Evoford editor can update course enquiries"
  on public.course_enquiries for update to authenticated
  using ((select public.is_evoford_admin()))
  with check ((select public.is_evoford_admin()));

drop policy if exists "Evoford editor can delete course enquiries" on public.course_enquiries;
create policy "Evoford editor can delete course enquiries"
  on public.course_enquiries for delete to authenticated
  using ((select public.is_evoford_admin()));

-- Advertising campaigns and enquiries
drop policy if exists "Evoford editor manages ad campaigns" on public.ad_campaigns;
create policy "Evoford editor manages ad campaigns"
  on public.ad_campaigns for all to authenticated
  using ((select public.is_evoford_admin()))
  with check ((select public.is_evoford_admin()));

drop policy if exists "Evoford editor manages ad enquiries" on public.ad_enquiries;
create policy "Evoford editor manages ad enquiries"
  on public.ad_enquiries for all to authenticated
  using ((select public.is_evoford_admin()))
  with check ((select public.is_evoford_admin()));

-- Academy project reviews; retain the existing status and score constraints.
drop policy if exists "Academy admin reads all project submissions" on public.academy_project_submissions;
create policy "Academy admin reads all project submissions"
  on public.academy_project_submissions for select to authenticated
  using ((select public.is_evoford_admin()));

drop policy if exists "Academy admin reviews project submissions" on public.academy_project_submissions;
create policy "Academy admin reviews project submissions"
  on public.academy_project_submissions for update to authenticated
  using ((select public.is_evoford_admin()))
  with check (
    (select public.is_evoford_admin())
    and status in ('pending_review', 'approved', 'revision_requested')
    and (final_score is null or (final_score >= 0 and final_score <= 10))
  );

-- News image storage
drop policy if exists "Admin can upload Evoford News images" on storage.objects;
create policy "Admin can upload Evoford News images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'news-images' and (select public.is_evoford_admin()));

drop policy if exists "Admin can update Evoford News images" on storage.objects;
create policy "Admin can update Evoford News images"
  on storage.objects for update to authenticated
  using (bucket_id = 'news-images' and (select public.is_evoford_admin()))
  with check (bucket_id = 'news-images' and (select public.is_evoford_admin()));

drop policy if exists "Admin can delete Evoford News images" on storage.objects;
create policy "Admin can delete Evoford News images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'news-images' and (select public.is_evoford_admin()));

-- Editorial submission attachments and advertising artwork
drop policy if exists "Evoford editor can attach advertising artwork" on storage.objects;
create policy "Evoford editor can attach advertising artwork"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'news-submissions' and (select public.is_evoford_admin()));

drop policy if exists "Evoford editor can read submission attachments" on storage.objects;
create policy "Evoford editor can read submission attachments"
  on storage.objects for select to authenticated
  using (bucket_id = 'news-submissions' and (select public.is_evoford_admin()));

-- Article comments moderation; public read and verified-user submission policies remain.
drop policy if exists "Admin manages article comments" on public.article_comments;
create policy "Admin manages article comments"
  on public.article_comments for all to authenticated
  using ((select public.is_evoford_admin()))
  with check ((select public.is_evoford_admin()));

-- Global maintenance switch
drop policy if exists "Authorised editor can update site settings" on public.site_settings;
create policy "Authorised editor can update site settings"
  on public.site_settings for update to authenticated
  using ((select public.is_evoford_admin()))
  with check ((select public.is_evoford_admin()));

-- Print edition access list
drop policy if exists "Print edition access admin only" on public.print_edition_access;
create policy "Print edition access admin only"
  on public.print_edition_access for all to authenticated
  using ((select public.is_evoford_admin()))
  with check ((select public.is_evoford_admin()));

-- Startup forum moderation
drop policy if exists "Editorial team manages startup forum topics" on public.startup_forum_topics;
create policy "Editorial team manages startup forum topics"
  on public.startup_forum_topics for all to authenticated
  using ((select public.is_evoford_admin()))
  with check ((select public.is_evoford_admin()));

drop policy if exists "Editorial team manages startup forum replies" on public.startup_forum_replies;
create policy "Editorial team manages startup forum replies"
  on public.startup_forum_replies for all to authenticated
  using ((select public.is_evoford_admin()))
  with check ((select public.is_evoford_admin()));
