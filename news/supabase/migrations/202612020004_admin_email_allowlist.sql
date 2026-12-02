-- Align database-side editorial permissions with the two accounts already
-- authorised by news/admin/admin-auth.js and the print-edition function.
-- Existing public/author policies are left unchanged.

create or replace function public.is_evoford_admin()
returns boolean
language sql
stable
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) in (
    'eepinedacarrasco@gmail.com',
    'speepineda@gmail.com'
  );
$$;

revoke all on function public.is_evoford_admin() from public;
grant execute on function public.is_evoford_admin() to authenticated;

-- RSS editorial inbox
drop policy if exists "Editors can manage imported items" on public.imported_items;
create policy "Editors can manage imported items"
  on public.imported_items for all to authenticated
  using (public.is_evoford_admin())
  with check (public.is_evoford_admin());

-- Comment moderation dictionary
drop policy if exists "Admin manages comment blocklist" on public.comment_blocklist;
create policy "Admin manages comment blocklist"
  on public.comment_blocklist for all to authenticated
  using (public.is_evoford_admin())
  with check (public.is_evoford_admin());

-- Opinion author profiles
drop policy if exists "Evoford admin can manage opinion authors" on public.opinion_authors;
create policy "Evoford admin can manage opinion authors"
  on public.opinion_authors for all to authenticated
  using (public.is_evoford_admin())
  with check (public.is_evoford_admin());

-- Dominican directory listings and submissions
drop policy if exists "Admin manages directory listings" on public.directory_listings;
create policy "Admin manages directory listings"
  on public.directory_listings for all to authenticated
  using (public.is_evoford_admin())
  with check (public.is_evoford_admin());

drop policy if exists "Admin manages directory submissions" on public.directory_submissions;
create policy "Admin manages directory submissions"
  on public.directory_submissions for all to authenticated
  using (public.is_evoford_admin())
  with check (public.is_evoford_admin());

-- News image storage
drop policy if exists "Admin can upload Evoford News images" on storage.objects;
create policy "Admin can upload Evoford News images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'news-images' and public.is_evoford_admin());

drop policy if exists "Admin can update Evoford News images" on storage.objects;
create policy "Admin can update Evoford News images"
  on storage.objects for update to authenticated
  using (bucket_id = 'news-images' and public.is_evoford_admin())
  with check (bucket_id = 'news-images' and public.is_evoford_admin());

drop policy if exists "Admin can delete Evoford News images" on storage.objects;
create policy "Admin can delete Evoford News images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'news-images' and public.is_evoford_admin());

-- Article comments moderation
drop policy if exists "Admin manages article comments" on public.article_comments;
create policy "Admin manages article comments"
  on public.article_comments for all to authenticated
  using (public.is_evoford_admin())
  with check (public.is_evoford_admin());

-- Global maintenance switch
drop policy if exists "Authorised editor can update site settings" on public.site_settings;
create policy "Authorised editor can update site settings"
  on public.site_settings for update to authenticated
  using (public.is_evoford_admin())
  with check (public.is_evoford_admin());

-- Editorial submissions
drop policy if exists "Evoford editor can read submissions" on public.article_submissions;
create policy "Evoford editor can read submissions"
  on public.article_submissions for select to authenticated
  using (public.is_evoford_admin());

drop policy if exists "Evoford editor can update submissions" on public.article_submissions;
create policy "Evoford editor can update submissions"
  on public.article_submissions for update to authenticated
  using (public.is_evoford_admin())
  with check (public.is_evoford_admin());

drop policy if exists "Admin deletes article submissions" on public.article_submissions;
create policy "Admin deletes article submissions"
  on public.article_submissions for delete to authenticated
  using (public.is_evoford_admin());

-- Print edition access list
drop policy if exists "Print edition access admin only" on public.print_edition_access;
create policy "Print edition access admin only"
  on public.print_edition_access for all to authenticated
  using (public.is_evoford_admin())
  with check (public.is_evoford_admin());

-- Startup forum moderation
drop policy if exists "Editorial team manages startup forum topics" on public.startup_forum_topics;
create policy "Editorial team manages startup forum topics"
  on public.startup_forum_topics for all to authenticated
  using (public.is_evoford_admin())
  with check (public.is_evoford_admin());

drop policy if exists "Editorial team manages startup forum replies" on public.startup_forum_replies;
create policy "Editorial team manages startup forum replies"
  on public.startup_forum_replies for all to authenticated
  using (public.is_evoford_admin())
  with check (public.is_evoford_admin());
