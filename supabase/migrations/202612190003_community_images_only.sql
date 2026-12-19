-- CourseFlow Community: restrict uploads strictly to images only (block video uploads in DB and Storage).
-- Preserves nullable video_path column for backward compatibility while prohibiting any video values.

update storage.buckets
set
  public = false,
  allowed_mime_types = array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif'
  ]
where id = 'community-images';

alter table public.posts drop constraint if exists posts_body_check;
alter table public.posts add constraint posts_body_check
  check (
    length(body) <= 5000
    and (length(trim(body)) > 0 or image_path is not null)
  );

alter table public.posts drop constraint if exists posts_no_video_check;
alter table public.posts add constraint posts_no_video_check
  check (video_path is null);

drop policy if exists community_images_select on storage.objects;
create policy community_images_select on storage.objects for select to authenticated
using (
  bucket_id = 'community-images'
  and public.has_community_access()
  and exists (
    select 1 from public.posts p
    where p.image_path = objects.name
  )
);

create or replace function public.community_validate_image_path()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.video_path is not null then
    raise exception 'Video uploads are not allowed in the community';
  end if;

  if new.image_path is not null then
    if split_part(new.image_path, '/', 1) <> new.user_id::text
       or position('..' in new.image_path) > 0
       or lower(new.image_path) !~ '\.(jpg|jpeg|png|webp|gif)$' then
      raise exception 'Image must belong to post author and use an allowed image extension';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists community_image_path_guard on public.posts;
create trigger community_image_path_guard
before insert or update of image_path, video_path on public.posts
for each row execute function public.community_validate_image_path();
