-- Integration check for a seeded test project with an admin, two learners and a published course.
begin;
do $$
declare lid uuid;
a uuid; b uuid; owner uuid; qid uuid;
begin
select l.id into strict lid from public.lessons l
 join public.subtopics t on t.id=l.subtopic_id
 join public.chapters ch on ch.id=t.chapter_id
 join public.courses c on c.id=l.course_id
 where c.published order by ch.position,ch.id,t.position,t.id,l.position,l.id limit 1;
select user_id into strict owner from public.admins limit 1;
select id into a from auth.users where email_confirmed_at is not null and email is not null and deleted_at is null and not exists(select from public.admins where user_id=auth.users.id) limit 1;
select id into b from auth.users where id<>a and not exists(select from public.admins where user_id=auth.users.id) limit 1;
if b is null then raise exception 'Need two learner accounts'; end if;
insert into public.enrollments(user_id,course_id) select u,course_id from public.lessons cross join unnest(array[a,b]) u where id=lid on conflict do nothing;
perform set_config('request.jwt.claim.sub',a::text,true);
set local role authenticated;
insert into public.lesson_questions(lesson_id,question) values(lid,'Temporary rollback test');
select id into strict qid from public.lesson_inbox(lid) where mine and question='Temporary rollback test';
begin
 perform public.answer_lesson_question(qid,'Invalid',true,0);
 raise exception 'Learner moderation allowed';
exception when raise_exception then if sqlerrm <> 'Admin required' then raise; end if; end;
perform set_config('request.jwt.claim.sub',b::text,true);
if exists(select from public.lesson_inbox(lid) where id=qid) then raise exception 'Private leak';end if;
perform set_config('request.jwt.claim.sub',owner::text,true);
perform public.answer_lesson_question(qid,'Shared answer',true,0);
if (select count(*) from public.communication_outbox where idempotency_key='enquiry-receipt:lesson-answer:'||qid and status='queued')<>1 then raise exception 'Missing email';end if;
perform set_config('request.jwt.claim.sub',a::text,true);
if not exists(select from public.my_lesson_notifications() where question_id=qid and unread) then raise exception 'Missing notification';end if;
perform public.read_lesson_notifications(qid,clock_timestamp());
if exists(select from public.my_lesson_notifications() where question_id=qid and unread) then raise exception 'Read failed';end if;
perform set_config('request.jwt.claim.sub',owner::text,true);
perform public.answer_lesson_question(qid,'Shared answer',false,1);
perform public.answer_lesson_question(qid,'Shared answer',true,2);
perform set_config('request.jwt.claim.sub',a::text,true);
if exists(select from public.my_lesson_notifications() where question_id=qid and unread) then raise exception 'Visibility generated alert';end if;
perform set_config('request.jwt.claim.sub',b::text,true);
if exists(select from public.my_lesson_notifications() where question_id=qid) then raise exception 'Cross-account notification';end if;
if not exists(select from public.lesson_inbox(lid) where id=qid and answer='Shared answer' and author is null) then raise exception 'Shared read failed';end if;
perform set_config('request.jwt.claim.sub',owner::text,true);
perform public.answer_lesson_question(qid,'Private answer',false,3);
if (select count(*) from public.communication_outbox where idempotency_key='enquiry-receipt:lesson-answer:'||qid)<>1 then raise exception 'Duplicate mail';end if;
perform set_config('request.jwt.claim.sub',b::text,true);
if exists(select from public.lesson_inbox(lid) where id=qid) then raise exception 'Unshare failed';end if;
perform set_config('request.jwt.claim.sub',a::text,true);
if not exists(select from public.my_lesson_notifications() where question_id=qid and unread and preview='Private answer') then raise exception 'Missing update';end if;
perform public.read_lesson_notifications(null,clock_timestamp());
if public.lesson_unread_count()<>0 then raise exception 'Read all failed';end if;
if not exists(select from public.lesson_inbox(lid) where id=qid and answer='Private answer') then raise exception 'Owner read failed';end if;
end $$;
rollback;
