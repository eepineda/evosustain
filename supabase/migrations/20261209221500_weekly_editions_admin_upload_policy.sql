drop policy if exists "Evoford admins upload weekly editions" on storage.objects;
create policy "Evoford admins upload weekly editions"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'weekly-editions'
  and (storage.foldername(name))[1] = 'published'
  and lower(coalesce(auth.jwt() ->> 'email', '')) in ('eepinedacarrasco@gmail.com','speepineda@gmail.com')
);

drop policy if exists "Evoford admins update weekly editions" on storage.objects;
create policy "Evoford admins update weekly editions"
on storage.objects for update to authenticated
using (
  bucket_id = 'weekly-editions'
  and (storage.foldername(name))[1] = 'published'
  and lower(coalesce(auth.jwt() ->> 'email', '')) in ('eepinedacarrasco@gmail.com','speepineda@gmail.com')
)
with check (
  bucket_id = 'weekly-editions'
  and (storage.foldername(name))[1] = 'published'
  and lower(coalesce(auth.jwt() ->> 'email', '')) in ('eepinedacarrasco@gmail.com','speepineda@gmail.com')
);
