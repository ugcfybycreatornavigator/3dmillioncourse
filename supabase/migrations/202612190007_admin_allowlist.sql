-- CourseFlow: Server-enforced administrator allowlist & verified auto-promotion.
-- Security model:
--   1. Only emails explicitly listed in public.admin_allowlist can gain admin access.
--   2. An email must be verified (auth.users.email_confirmed_at IS NOT NULL) before
--      promotion into public.admins occurs.
--   3. Clients can never write to public.admin_allowlist or public.admins directly.
--   4. No passwords are stored in this migration or in application source code.

create table if not exists public.admin_allowlist (
  email text primary key check (email = lower(btrim(email)) and position('@' in email) > 1),
  note text not null default '',
  created_at timestamptz not null default now()
);

alter table public.admin_allowlist enable row level security;

-- Lock down direct mutations; only admins can inspect the allowlist.
revoke all on table public.admin_allowlist from public, anon, authenticated;
grant select on table public.admin_allowlist to authenticated;

drop policy if exists admin_allowlist_admin_read on public.admin_allowlist;
create policy admin_allowlist_admin_read on public.admin_allowlist
  for select to authenticated
  using (public.is_admin());

-- Pre-authorize the owner admin email (account password is set during signup / in Supabase Auth).
insert into public.admin_allowlist (email, note)
values ('ugcfybycreatornavigator@gmail.com', 'Primary administrator email')
on conflict (email) do nothing;

-- Automatically promote verified allowlisted users into public.admins.
create or replace function public.promote_allowlisted_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email_confirmed_at is not null
     and new.email is not null
     and exists (
       select 1
       from public.admin_allowlist a
       where a.email = lower(btrim(new.email))
     )
  then
    insert into public.admins (user_id)
    values (new.id)
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;

revoke all on function public.promote_allowlisted_admin() from public, anon, authenticated;

drop trigger if exists on_auth_user_promote_admin on auth.users;
create trigger on_auth_user_promote_admin
  after insert or update of email_confirmed_at, email on auth.users
  for each row execute function public.promote_allowlisted_admin();

-- Backfill any already-verified allowlisted account immediately.
insert into public.admins (user_id)
select u.id
from auth.users u
join public.admin_allowlist a on a.email = lower(btrim(u.email))
where u.email_confirmed_at is not null
on conflict (user_id) do nothing;

-- Safe RPC callable by an authenticated user right after sign-in / OTP verification
-- to ensure promotion is synced immediately before checking admin access.
create or replace function public.claim_admin_access()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_confirmed timestamptz;
  v_is_admin boolean := false;
begin
  if v_uid is null then
    return false;
  end if;

  select u.email, u.email_confirmed_at
  into v_email, v_confirmed
  from auth.users u
  where u.id = v_uid;

  if v_confirmed is not null
     and v_email is not null
     and exists (
       select 1
       from public.admin_allowlist a
       where a.email = lower(btrim(v_email))
     )
  then
    insert into public.admins (user_id)
    values (v_uid)
    on conflict (user_id) do nothing;
  end if;

  select exists (
    select 1 from public.admins where user_id = v_uid
  ) into v_is_admin;

  return v_is_admin;
end;
$$;

revoke all on function public.claim_admin_access() from public, anon;
grant execute on function public.claim_admin_access() to authenticated;
