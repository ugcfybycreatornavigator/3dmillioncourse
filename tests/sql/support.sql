begin;
select set_config('test.staff',(select user_id::text from public.admins limit 1),true) is not null as staff_available,
 set_config('test.student',(select id::text from auth.users where not exists(select 1 from public.admins where user_id=auth.users.id) limit 1),true) is not null as student_available;
set local role authenticated;
do $$
declare tid uuid; mid uuid; stamp timestamptz;
begin
 perform set_config('request.jwt.claim.sub', current_setting('test.student'),true);
 tid:=public.support_send('test only',null,'Rollback check','Other','/9j/2Q==');
 select id into strict mid from public.support_messages where ticket_id=tid;
 if public.support_image(mid) is distinct from '/9j/2Q==' then raise exception 'image mismatch';end if;
 begin
  perform public.support_status(tid,'Resolved',now());
  raise exception 'bad status grant';
 exception when others then if sqlerrm<>'Admin required' then raise;end if;end;
 perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 if exists(select from public.support_tickets where id=tid) or exists(select from public.support_messages where ticket_id=tid) or public.support_image(mid) is not null then raise exception 'isolation failure';end if;
 begin
  perform public.support_send('test',tid);
  raise exception 'bad reply grant';
 exception when others then if sqlerrm<>'Ticket unavailable' then raise;end if;end;
 perform set_config('request.jwt.claim.sub',current_setting('test.staff'),true);
 if public.support_image(mid) is null then raise exception 'no admin access';end if;
 perform public.support_send('test staff reply',tid);
 select updated_at into strict stamp from public.support_tickets where id=tid and status='In progress';
 perform public.support_status(tid,'Resolved',stamp);
 perform set_config('request.jwt.claim.sub',current_setting('test.student'),true);
 if not exists(select from public.support_tickets where id=tid and status='Resolved') then raise exception 'resolve failed';end if;
 perform public.support_send('reopen',tid);
 if not exists(select from public.support_tickets where id=tid and status='Open') or (select count(*) from public.support_messages where ticket_id=tid)<>3 then raise exception 'reopen failed';end if;
end $$;
select 'support checks passed' as result;
rollback;
