-- CourseFlow Community: add image + video attachments up to 50 MB (still private & signed URLs only).
-- Forward, backward-compatible migration; preserves existing image_path column and paid-membership RLS.

alter table public.posts add column if not exists video_path text;

alter table public.posts drop constraint if exists posts_body_check;
alter table public.posts add constraint posts_body_check
  check (
    length(body) <= 5000
    and (length(trim(body)) > 0 or image_path is not null or video_path is not null)
  );

alter table public.posts drop constraint if exists posts_single_media_check;
alter table public.posts add constraint posts_single_media_check
  check (not (image_path is not null and video_path is not null));

create index if not exists idx_posts_image_path on public.posts(image_path) where image_path is not null;
create index if not exists idx_posts_video_path on public.posts(video_path) where video_path is not null;

-- Keep private bucket, raise limit to 50 MiB (52428800 bytes), allow safe image and video MIME types only (no audio).
update storage.buckets
set
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'video/mp4',
    'video/webm',
    'video/quicktime'
  ]
where id = 'community-images';

-- Allow signed reads only for paid members/admins and only for media linked to an existing post.
drop policy if exists community_images_select on storage.objects;
create policy community_images_select on storage.objects for select to authenticated
using (
  bucket_id = 'community-images'
  and public.has_community_access()
  and exists (
    select 1 from public.posts p
    where p.image_path = objects.name or p.video_path = objects.name
  )
);

-- Enforce author ownership, no path traversal, and expected extension for both image_path and video_path.
create or replace function public.community_validate_image_path()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.image_path is not null then
    if split_part(new.image_path, '/', 1) <> new.user_id::text
       or position('..' in new.image_path) > 0
       or lower(new.image_path) !~ '\.(jpg|jpeg|png|webp|gif)$' then
      raise exception 'Image must belong to post author and use an allowed image extension';
    end if;
  end if;

  if new.video_path is not null then
    if split_part(new.video_path, '/', 1) <> new.user_id::text
       or position('..' in new.video_path) > 0
       or lower(new.video_path) !~ '\.(mp4|webm|mov)$' then
      raise exception 'Video must belong to post author and use an allowed video extension';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists community_image_path_guard on public.posts;
create trigger community_image_path_guard
before insert or update of image_path, video_path on public.posts
for each row execute function public.community_validate_image_path();
