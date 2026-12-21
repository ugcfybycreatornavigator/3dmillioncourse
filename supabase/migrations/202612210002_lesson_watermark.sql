begin;
-- Only expose the suffix needed by the playback function, never the order or phone.
create function public.lesson_phone_suffix(who uuid, lid uuid)
returns text language sql stable security definer set search_path='' as $$
  select right(regexp_replace(o.buyer_phone,'[^0-9]','','g'),4)
  from public.orders o join public.lessons l on l.course_id=o.course_id
  where l.id=lid and o.user_id=who and o.status='paid'
    and length(regexp_replace(o.buyer_phone,'[^0-9]','','g'))>=8
    and public.frameio_user_can_open(who,lid)
  order by o.created_at desc limit 1
$$;
revoke all on function public.lesson_phone_suffix(uuid,uuid) from public,anon,authenticated;
grant execute on function public.lesson_phone_suffix(uuid,uuid) to service_role;
notify pgrst,'reload schema';
commit;
