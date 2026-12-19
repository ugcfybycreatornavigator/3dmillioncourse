-- CourseFlow Community: allow all authenticated users to participate (post, image/video <=50MB, like, comment, reshare)
-- while keeping anonymous visitors restricted to the 2-post text-only preview and all media private via signed URLs.

create or replace function public.has_community_access()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select (select auth.uid()) is not null;
$$;

revoke all on function public.has_community_access() from public, anon;
grant execute on function public.has_community_access() to authenticated;

-- Defense in depth: only admins can create posts in the Announcements category.
drop policy if exists posts_create on public.posts;
create policy posts_create on public.posts
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and public.has_community_access()
  and (category <> 'Announcements' or public.is_admin())
);

-- Reposts / reshares (Twitter/X-style)
create table if not exists public.reposts (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create index if not exists idx_reposts_post_id on public.reposts(post_id);
create index if not exists idx_reposts_created_at on public.reposts(created_at desc);

alter table public.reposts enable row level security;
revoke all on public.reposts from public, anon;
grant select, insert, delete on public.reposts to authenticated;

drop policy if exists reposts_read on public.reposts;
create policy reposts_read on public.reposts
for select to authenticated
using (public.has_community_access());

drop policy if exists reposts_create on public.reposts;
create policy reposts_create on public.reposts
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and public.has_community_access()
);

drop policy if exists reposts_delete on public.reposts;
create policy reposts_delete on public.reposts
for delete to authenticated
using (
  user_id = (select auth.uid())
  or public.is_admin()
);
