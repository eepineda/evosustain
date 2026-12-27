-- Event-driven delivery for approved EVOFORD NEWS editions.
-- The control is OFF by default. The existing periodic cron remains disabled.

insert into public.site_settings (key, value, updated_at)
values ('edition_auto_send', '{"enabled": false}'::jsonb, now())
on conflict (key) do nothing;

create or replace function public.enqueue_edition_delivery_worker_request()
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, net
as $function$
declare
  v_secret text;
begin
  v_secret := public.get_edition_delivery_cron_secret();
  if v_secret is null or length(v_secret) < 32 then
    raise warning 'Edition delivery event was not dispatched: cron secret is unavailable.';
    return;
  end if;

  perform net.http_post(
    url := 'https://poywsdigujbarvnzbfnz.supabase.co/functions/v1/send-edition-email',
    body := '{"action":"process_one"}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-edition-cron-secret', v_secret
    ),
    timeout_milliseconds := 5000
  );
end;
$function$;

create or replace function public.dispatch_edition_delivery_on_queue_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_enabled boolean;
begin
  if new.status is distinct from 'pending' or new.auto_send is not true then
    return new;
  end if;

  if tg_op = 'UPDATE'
     and old.status = 'pending'
     and old.auto_send is true then
    return new;
  end if;

  select coalesce((value ->> 'enabled')::boolean, false)
    into v_enabled
    from public.site_settings
   where key = 'edition_auto_send';

  if v_enabled is true then
    perform public.enqueue_edition_delivery_worker_request();
  end if;

  return new;
end;
$function$;

drop trigger if exists edition_delivery_event_dispatch on public.edition_delivery_queue;
create trigger edition_delivery_event_dispatch
after insert or update of status, auto_send
on public.edition_delivery_queue
for each row
execute function public.dispatch_edition_delivery_on_queue_change();

create or replace function public.dispatch_pending_editions_when_auto_send_enabled()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_job record;
begin
  if new.key is distinct from 'edition_auto_send'
     or coalesce((new.value ->> 'enabled')::boolean, false) is not true then
    return new;
  end if;

  if tg_op = 'UPDATE'
     and coalesce((old.value ->> 'enabled')::boolean, false) is true then
    return new;
  end if;

  for v_job in
    select id
      from public.edition_delivery_queue
     where status = 'pending'
       and auto_send is true
     order by created_at, id
  loop
    perform public.enqueue_edition_delivery_worker_request();
  end loop;

  return new;
end;
$function$;

drop trigger if exists edition_auto_send_enable_dispatch on public.site_settings;
create trigger edition_auto_send_enable_dispatch
after insert or update of value
on public.site_settings
for each row
when (new.key = 'edition_auto_send')
execute function public.dispatch_pending_editions_when_auto_send_enabled();

create or replace function public.dispatch_edition_delivery_on_approval()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_enabled boolean;
  v_job record;
begin
  if new.status is distinct from 'published'
     or new.distribution_approved_at is null then
    return new;
  end if;

  if tg_op = 'UPDATE'
     and old.status = 'published'
     and old.distribution_approved_at is not null then
    return new;
  end if;

  select coalesce((value ->> 'enabled')::boolean, false)
    into v_enabled
    from public.site_settings
   where key = 'edition_auto_send';

  if v_enabled is not true then
    return new;
  end if;

  for v_job in
    select id
      from public.edition_delivery_queue
     where edition_id = new.id
       and status = 'pending'
       and auto_send is true
     order by created_at, id
  loop
    perform public.enqueue_edition_delivery_worker_request();
  end loop;

  return new;
end;
$function$;

drop trigger if exists edition_delivery_approval_dispatch on public.published_editions;
create trigger edition_delivery_approval_dispatch
after update of status, distribution_approved_at
on public.published_editions
for each row
execute function public.dispatch_edition_delivery_on_approval();

revoke all on function public.enqueue_edition_delivery_worker_request() from public, anon, authenticated;
revoke all on function public.dispatch_edition_delivery_on_queue_change() from public, anon, authenticated;
revoke all on function public.dispatch_pending_editions_when_auto_send_enabled() from public, anon, authenticated;
revoke all on function public.dispatch_edition_delivery_on_approval() from public, anon, authenticated;
