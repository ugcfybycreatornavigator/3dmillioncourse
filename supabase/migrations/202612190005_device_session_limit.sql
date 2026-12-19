-- CourseFlow: Server-enforced maximum of 2 concurrent active devices per user.
-- All reads and writes go through SECURITY DEFINER RPCs protected by per-user
-- advisory transaction locks so concurrent logins cannot race past the limit.

create table if not exists public.user_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null check (length(device_id) between 16 and 128),
  label text not null default 'Web browser' check (length(label) between 1 and 120),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  constraint user_devices_user_device_key unique (user_id, device_id)
);

create index if not exists idx_user_devices_user_seen
  on public.user_devices (user_id, last_seen_at desc);

alter table public.user_devices enable row level security;

-- Lock down direct table access; clients must go through validated RPCs.
revoke all on table public.user_devices from public, anon, authenticated;

-- Register the current device on login/session restore.
-- Returns { allowed: true, max_devices: 2, active_count } when permitted, or
-- { allowed: false, reason: 'device_limit_reached', max_devices: 2, active_devices: [...] }.
create or replace function public.register_user_device(
  p_device_id text,
  p_label text default 'Web browser'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_device_id text := btrim(coalesce(p_device_id, ''));
  v_label text := left(coalesce(nullif(btrim(coalesce(p_label, '')), ''), 'Web browser'), 120);
  v_max_devices constant integer := 2;
  v_stale_after constant interval := interval '30 days';
  v_exists boolean;
  v_active_count integer;
  v_devices jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if length(v_device_id) < 16 or length(v_device_id) > 128 then
    raise exception 'Invalid device identifier' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 0));

  delete from public.user_devices
  where user_id = v_uid
    and last_seen_at < now() - v_stale_after;

  select exists (
    select 1
    from public.user_devices
    where user_id = v_uid
      and device_id = v_device_id
  ) into v_exists;

  if v_exists then
    update public.user_devices
    set label = v_label,
        last_seen_at = now()
    where user_id = v_uid
      and device_id = v_device_id;

    select count(*)::integer
    from public.user_devices
    where user_id = v_uid
    into v_active_count;

    return jsonb_build_object(
      'allowed', true,
      'max_devices', v_max_devices,
      'active_count', v_active_count
    );
  end if;

  select count(*)::integer
  from public.user_devices
  where user_id = v_uid
  into v_active_count;

  if v_active_count < v_max_devices then
    insert into public.user_devices (user_id, device_id, label, created_at, last_seen_at)
    values (v_uid, v_device_id, v_label, now(), now());

    return jsonb_build_object(
      'allowed', true,
      'max_devices', v_max_devices,
      'active_count', v_active_count + 1
    );
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'device_id', d.device_id,
        'label', d.label,
        'created_at', d.created_at,
        'last_seen_at', d.last_seen_at
      )
      order by d.last_seen_at desc, d.created_at desc
    ),
    '[]'::jsonb
  )
  from public.user_devices d
  where d.user_id = v_uid
  into v_devices;

  return jsonb_build_object(
    'allowed', false,
    'reason', 'device_limit_reached',
    'max_devices', v_max_devices,
    'active_count', v_active_count,
    'active_devices', v_devices
  );
end;
$$;

revoke all on function public.register_user_device(text, text) from public, anon;
grant execute on function public.register_user_device(text, text) to authenticated;

-- Keep an active device alive and detect if it was removed or replaced remotely.
create or replace function public.heartbeat_user_device(
  p_device_id text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_device_id text := btrim(coalesce(p_device_id, ''));
  v_max_devices constant integer := 2;
  v_stale_after constant interval := interval '30 days';
  v_updated integer;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if length(v_device_id) < 16 or length(v_device_id) > 128 then
    return jsonb_build_object('active', false, 'reason', 'invalid_device', 'max_devices', v_max_devices);
  end if;

  update public.user_devices
  set last_seen_at = now()
  where user_id = v_uid
    and device_id = v_device_id
    and last_seen_at >= now() - v_stale_after;

  get diagnostics v_updated = row_count;

  if v_updated > 0 then
    return jsonb_build_object('active', true, 'max_devices', v_max_devices);
  end if;

  return jsonb_build_object('active', false, 'reason', 'device_removed', 'max_devices', v_max_devices);
end;
$$;

revoke all on function public.heartbeat_user_device(text) from public, anon;
grant execute on function public.heartbeat_user_device(text) to authenticated;

-- Atomically remove one existing device and register the current device.
create or replace function public.replace_user_device(
  p_old_device_id text,
  p_new_device_id text,
  p_new_label text default 'Web browser'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_old_id text := btrim(coalesce(p_old_device_id, ''));
  v_new_id text := btrim(coalesce(p_new_device_id, ''));
  v_label text := left(coalesce(nullif(btrim(coalesce(p_new_label, '')), ''), 'Web browser'), 120);
  v_max_devices constant integer := 2;
  v_stale_after constant interval := interval '30 days';
  v_exists boolean;
  v_active_count integer;
  v_devices jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if length(v_old_id) < 16 or length(v_old_id) > 128 or length(v_new_id) < 16 or length(v_new_id) > 128 then
    raise exception 'Invalid device identifier' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 0));

  delete from public.user_devices
  where user_id = v_uid
    and (device_id = v_old_id or last_seen_at < now() - v_stale_after);

  select exists (
    select 1
    from public.user_devices
    where user_id = v_uid
      and device_id = v_new_id
  ) into v_exists;

  if v_exists then
    update public.user_devices
    set label = v_label,
        last_seen_at = now()
    where user_id = v_uid
      and device_id = v_new_id;

    select count(*)::integer
    from public.user_devices
    where user_id = v_uid
    into v_active_count;

    return jsonb_build_object(
      'allowed', true,
      'max_devices', v_max_devices,
      'active_count', v_active_count
    );
  end if;

  select count(*)::integer
  from public.user_devices
  where user_id = v_uid
  into v_active_count;

  if v_active_count < v_max_devices then
    insert into public.user_devices (user_id, device_id, label, created_at, last_seen_at)
    values (v_uid, v_new_id, v_label, now(), now());

    return jsonb_build_object(
      'allowed', true,
      'max_devices', v_max_devices,
      'active_count', v_active_count + 1
    );
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'device_id', d.device_id,
        'label', d.label,
        'created_at', d.created_at,
        'last_seen_at', d.last_seen_at
      )
      order by d.last_seen_at desc, d.created_at desc
    ),
    '[]'::jsonb
  )
  from public.user_devices d
  where d.user_id = v_uid
  into v_devices;

  return jsonb_build_object(
    'allowed', false,
    'reason', 'device_limit_reached',
    'max_devices', v_max_devices,
    'active_count', v_active_count,
    'active_devices', v_devices
  );
end;
$$;

revoke all on function public.replace_user_device(text, text, text) from public, anon;
grant execute on function public.replace_user_device(text, text, text) to authenticated;

-- Remove a device slot (used on sign-out or from Account > Active devices).
create or replace function public.unregister_user_device(
  p_device_id text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_device_id text := btrim(coalesce(p_device_id, ''));
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if length(v_device_id) < 16 or length(v_device_id) > 128 then
    return;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 0));

  delete from public.user_devices
  where user_id = v_uid
    and device_id = v_device_id;
end;
$$;

revoke all on function public.unregister_user_device(text) from public, anon;
grant execute on function public.unregister_user_device(text) to authenticated;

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

  delete from public.user_devices
  where user_id = v_uid
    and last_seen_at < now() - v_stale_after;

  return query
  select d.device_id, d.label, d.created_at, d.last_seen_at
  from public.user_devices d
  where d.user_id = v_uid
  order by d.last_seen_at desc, d.created_at desc;
end;
$$;

revoke all on function public.list_user_devices() from public, anon;
grant execute on function public.list_user_devices() to authenticated;
