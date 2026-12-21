begin;
create table if not exists public.tool_access (
  tool_id text primary key check (tool_id in (
    'bento-builder','studio','print-cost','stl-fixer','stl-finder',
    'print-doctor','calculators','utilities'
  )),
  enabled boolean not null default false
);
alter table public.tool_access enable row level security;
revoke all on public.tool_access from public, anon, authenticated;
grant select on public.tool_access to anon, authenticated;
grant update(enabled) on public.tool_access to authenticated;
drop policy if exists tool_visibility on public.tool_access;
create policy tool_visibility on public.tool_access for select to anon, authenticated using (true);
drop policy if exists tool_admin on public.tool_access;
create policy tool_admin on public.tool_access for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
insert into public.tool_access(tool_id) values
 ('bento-builder'),('studio'),('print-cost'),('stl-fixer'),('stl-finder'),
 ('print-doctor'),('calculators'),('utilities')
on conflict do nothing;

-- Preserve existing owner policies and launchpad records.
drop policy if exists calculation_access on public.lab_entries;
create policy calculation_access on public.lab_entries as restrictive for all to authenticated
  using (kind <> 'calculations' or exists (
    select 1 from public.tool_access where tool_id='print-cost' and enabled
  ));
commit;
