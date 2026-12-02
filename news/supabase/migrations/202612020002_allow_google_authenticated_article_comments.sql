-- Only Google-verified Supabase identities may publish article comments.
drop policy if exists "Authenticated users can submit approved comments" on public.article_comments;
create policy "Google users can submit approved comments"
  on public.article_comments for insert to authenticated
  with check (
    auth.uid() = user_id
    and status = 'approved'
    and coalesce(auth.jwt()->'app_metadata'->'providers', '[]'::jsonb) ? 'google'
  );

create or replace function public.guard_article_comment()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  clean_body text;
  blocked record;
begin
  if auth.uid() is null or new.user_id is distinct from auth.uid() then
    raise exception 'Debes iniciar sesión con Google para comentar.';
  end if;
  if not (coalesce(auth.jwt()->'app_metadata'->'providers', '[]'::jsonb) ? 'google') then
    raise exception 'Debes validar tu cuenta con Google para comentar.';
  end if;
  new.status := 'approved';
  new.author_name := left(trim(coalesce(new.author_name, 'Lector')), 60);
  clean_body := lower(coalesce(new.body, ''));
  if char_length(trim(coalesce(new.body, ''))) < 3 or char_length(new.body) > 2000 then
    raise exception 'El comentario debe tener entre 3 y 2000 caracteres.';
  end if;
  for blocked in select term, category from public.comment_blocklist where active loop
    if position(lower(blocked.term) in clean_body) > 0 then
      raise exception 'El comentario contiene una expresión no permitida (%). Modifica el texto.', blocked.category;
    end if;
  end loop;
  if clean_body ~ '(https?://|www\\.)' or (length(new.body) - length(replace(new.body, '@', ''))) > 2 then
    raise exception 'No se permiten enlaces ni mensajes promocionales en los comentarios.';
  end if;
  if clean_body ~ '(.)\\1{7,}'
     or (length(regexp_replace(new.body, '[^A-Z]', '', 'g')) > 20
       and length(regexp_replace(new.body, '[^A-Za-z]', '', 'g')) > 0
       and length(regexp_replace(new.body, '[^A-Z]', '', 'g'))::numeric /
           length(regexp_replace(new.body, '[^A-Za-z]', '', 'g')) > 0.75) then
    raise exception 'El comentario parece contener texto repetitivo o spam.';
  end if;
  if exists (select 1 from public.article_comments c where c.user_id = new.user_id and c.created_at > now() - interval '30 seconds') then
    raise exception 'Espera unos segundos antes de publicar otro comentario.';
  end if;
  return new;
end;
$$;
