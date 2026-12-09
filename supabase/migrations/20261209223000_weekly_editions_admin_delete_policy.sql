drop policy if exists "Evoford admins delete weekly editions" on storage.objects;
create policy "Evoford admins delete weekly editions"
on storage.objects for delete to authenticated
using (
  bucket_id = 'weekly-editions'
  and (storage.foldername(name))[1] = 'published'
  and lower(coalesce(auth.jwt() ->> 'email', '')) in ('eepinedacarrasco@gmail.com','speepineda@gmail.com')
);