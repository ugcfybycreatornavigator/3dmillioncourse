-- CourseFlow Community separation:
-- 1) Public Community (scope = 'public', /community): any signed-in user can read, post text+images, like, reply, and repost.
-- 2) Dashboard Community (scope = 'dashboard', /app/community): strictly restricted to paid-course members and admins.
-- Enforced in Postgres RLS, Storage RLS, and community_preview() RPC (never client-only).

alter table public.posts add column if not exists scope text not null default 'public';

alter table public.posts drop constraint if exists posts_scope_check;
alter table public.posts add constraint posts_scope_check
  check (scope in ('public', 'dashboard'));

create index if not exists idx_posts_scope_created on public.posts(scope, created_at desc);

-- Any authenticated user may use the Public Community.
create or replace function public.has_public_community_access()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select (select auth.uid()) is not null;
$$;

revoke all on function public.has_public_community_access() from public, anon;
grant execute on function public.has_public_community_access() to authenticated;

-- Keep legacy alias aligned to public community access.
create or replace function public.has_community_access()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select public.has_public_community_access();
$$;

revoke all on function public.has_community_access() from public, anon;
grant execute on function public.has_community_access() to authenticated;

-- Only admins or users enrolled in a paid course (price > 0) may access the main Dashboard Community.
create or replace function public.has_dashboard_community_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and (
      public.is_admin()
      or exists (
        select 1
        from public.enrollments e
        join public.courses c on c.id = e.course_id
        where e.user_id = (select auth.uid())
          and c.price > 0
      )
    );
$$;

revoke all on function public.has_dashboard_community_access() from public, anon;
grant execute on function public.has_dashboard_community_access() to authenticated;

-- Anonymous preview returns ONLY 2 recent text-only Public Community posts (never dashboard posts or Announcements).
create or replace function public.community_preview()
returns table(id uuid, title text, body text, category text, created_at timestamptz, author_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    p.title,
    left(p.body, 650),
    p.category,
    p.created_at,
    coalesce(nullif(pr.name, ''), 'Community member') as author_name
  from public.posts p
  left join public.profiles pr on pr.id = p.user_id
  where p.scope = 'public'
    and p.category <> 'Announcements'
  order by p.created_at desc, p.id desc
  limit 2;
$$;

revoke all on function public.community_preview() from public;
grant execute on function public.community_preview() to anon, authenticated;

-- Posts RLS: strict scope isolation
drop policy if exists posts_read on public.posts;
create policy posts_read on public.posts
for select to authenticated
using (
  (scope = 'public' and public.has_public_community_access())
  or (scope = 'dashboard' and public.has_dashboard_community_access())
);

drop policy if exists posts_create on public.posts;
create policy posts_create on public.posts
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (category <> 'Announcements' or public.is_admin())
  and (
    (scope = 'public' and public.has_public_community_access())
    or (scope = 'dashboard' and public.has_dashboard_community_access())
  )
);

drop policy if exists posts_update on public.posts;
create policy posts_update on public.posts
for update to authenticated
using (
  (
    user_id = (select auth.uid())
    and (
      (scope = 'public' and public.has_public_community_access())
      or (scope = 'dashboard' and public.has_dashboard_community_access())
    )
  )
  or public.is_admin()
)
with check (
  (
    user_id = (select auth.uid())
    and (category <> 'Announcements' or public.is_admin())
    and (
      (scope = 'public' and public.has_public_community_access())
      or (scope = 'dashboard' and public.has_dashboard_community_access())
    )
  )
  or public.is_admin()
);

drop policy if exists posts_delete on public.posts;
create policy posts_delete on public.posts
for delete to authenticated
using (
  (
    user_id = (select auth.uid())
    and (
      (scope = 'public' and public.has_public_community_access())
      or (scope = 'dashboard' and public.has_dashboard_community_access())
    )
  )
  or public.is_admin()
);

-- Comments RLS: enforce post scope while preserving lesson_id check untouched
drop policy if exists comments_read on public.comments;
create policy comments_read on public.comments
for select to authenticated
using (
  (
    post_id is not null
    and exists (
      select 1 from public.posts p
      where p.id = comments.post_id
        and (
          (p.scope = 'public' and public.has_public_community_access())
          or (p.scope = 'dashboard' and public.has_dashboard_community_access())
        )
    )
  )
  or (
    lesson_id is not null
    and (public.can_open_lesson(lesson_id) or public.is_admin())
  )
);

drop policy if exists comments_create on public.comments;
create policy comments_create on public.comments
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (
    (
      post_id is not null
      and exists (
        select 1 from public.posts p
        where p.id = comments.post_id
          and (
            (p.scope = 'public' and public.has_public_community_access())
            or (p.scope = 'dashboard' and public.has_dashboard_community_access())
          )
      )
    )
    or (
      lesson_id is not null
      and public.can_open_lesson(lesson_id)
    )
  )
);

-- Likes RLS: scope to accessible posts
drop policy if exists likes_read on public.likes;
create policy likes_read on public.likes
for select to authenticated
using (
  exists (
    select 1 from public.posts p
    where p.id = likes.post_id
      and (
        (p.scope = 'public' and public.has_public_community_access())
        or (p.scope = 'dashboard' and public.has_dashboard_community_access())
      )
  )
);

drop policy if exists likes_create on public.likes;
create policy likes_create on public.likes
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.posts p
    where p.id = likes.post_id
      and (
        (p.scope = 'public' and public.has_public_community_access())
        or (p.scope = 'dashboard' and public.has_dashboard_community_access())
      )
  )
);

drop policy if exists likes_delete on public.likes;
create policy likes_delete on public.likes
for delete to authenticated
using (
  user_id = (select auth.uid())
  or public.is_admin()
);

-- Reposts RLS: scope to accessible posts
drop policy if exists reposts_read on public.reposts;
create policy reposts_read on public.reposts
for select to authenticated
using (
  exists (
    select 1 from public.posts p
    where p.id = reposts.post_id
      and (
        (p.scope = 'public' and public.has_public_community_access())
        or (p.scope = 'dashboard' and public.has_dashboard_community_access())
      )
  )
);

drop policy if exists reposts_create on public.reposts;
create policy reposts_create on public.reposts
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.posts p
    where p.id = reposts.post_id
      and (
        (p.scope = 'public' and public.has_public_community_access())
        or (p.scope = 'dashboard' and public.has_dashboard_community_access())
      )
  )
);

drop policy if exists reposts_delete on public.reposts;
create policy reposts_delete on public.reposts
for delete to authenticated
using (
  user_id = (select auth.uid())
  or public.is_admin()
);

-- Storage RLS: prevent free users from signing image URLs belonging to dashboard-community posts
drop policy if exists community_images_select on storage.objects;
create policy community_images_select on storage.objects
for select to authenticated
using (
  bucket_id = 'community-images'
  and exists (
    select 1 from public.posts p
    where p.image_path = objects.name
      and (
        (p.scope = 'public' and public.has_public_community_access())
        or (p.scope = 'dashboard' and public.has_dashboard_community_access())
      )
  )
);
