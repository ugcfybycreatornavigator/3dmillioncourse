begin;
-- Only the server-side Frame.io function needs these operations.
grant select (user_id) on public.admins to service_role;
grant select (id, frameio_ready), update (frameio_ready) on public.lessons to service_role;
grant select, insert, update, delete on public.frameio_lesson_links to service_role;
notify pgrst, 'reload schema';
commit;
