-- List active devices for the signed-in user (after pruning stale entries).
create or replace function public.list_user_devices()
returns table(
  device_id text,
  label text,
  created_at timestamptz,
  last_seen_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_stale_after constant interval := interval '30 days';
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 0));

  delete from public.user_devices as stale
  where stale.user_id = v_uid
    and stale.last_seen_at < now() - v_stale_after;

  return query
  select d.device_id, d.label, d.created_at, d.last_seen_at
  from public.user_devices d
  where d.user_id = v_uid
  order by d.last_seen_at desc, d.created_at desc;
end;
$$;
