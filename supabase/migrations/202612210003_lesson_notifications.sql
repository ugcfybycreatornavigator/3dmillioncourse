begin;

-- Keep one notification per question. Reading never changes the answer revision.
alter table public.lesson_questions
  add column answered_at timestamptz,
  add column answer_read_at timestamptz;
update public.lesson_questions set answered_at=created_at where answer is not null;
create index lesson_notifications_by_author on public.lesson_questions(author_id,answered_at desc)
  where answered_at is not null;

create function public.notify_lesson_answer() returns trigger
language plpgsql security definer set search_path='' as $$
declare recipient text;
begin
  if new.answer is null or new.answer is not distinct from old.answer then return new; end if;
  new.answered_at=clock_timestamp();
  new.answer_read_at=null;
  if old.answer is null then
    select email into recipient from auth.users
      where id=new.author_id and email_confirmed_at is not null and deleted_at is null;
    if recipient is not null and recipient<>'' then
      -- The scoped SMTP worker claims the enquiry-receipt namespace every minute.
      insert into public.communication_outbox(channel,destination,subject,body,idempotency_key)
      values('email',recipient,'3dmillionaire | Your lesson question is resolved',
        E'Hello,\n\nYour instructor has answered your question. Sign in to 3dmillionaire, open Notifications and select the reply to read it in your lesson.\n\nIf you still need help, ask a follow-up question in Lesson Q&A.\n\nTeam 3dmillionaire',
        'enquiry-receipt:lesson-answer:'||new.id)
      on conflict(idempotency_key) do nothing;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.notify_lesson_answer() from public,anon,authenticated;
create trigger lesson_answer_notification before update of answer on public.lesson_questions
  for each row execute function public.notify_lesson_answer();

create function public.my_lesson_notifications()
returns table(question_id uuid,lesson_id uuid,course_id uuid,lesson text,course text,
              question text,preview text,answered_at timestamptz,unread boolean)
language sql stable security definer set search_path='' as $$
  select q.id,q.lesson_id,l.course_id,l.title,c.title,left(q.question,180),left(q.answer,240),
         q.answered_at,q.answer_read_at is null
  from public.lesson_questions q
  join public.lessons l on l.id=q.lesson_id
  join public.courses c on c.id=l.course_id
  where q.author_id=auth.uid() and q.answered_at is not null and public.can_open_lesson(q.lesson_id)
  order by q.answered_at desc,q.id
$$;

create function public.lesson_unread_count() returns bigint
language sql stable security definer set search_path='' as $$
  select count(*) from public.lesson_questions q where q.author_id=auth.uid()
  and q.answered_at is not null and q.answer_read_at is null and public.can_open_lesson(q.lesson_id)
$$;

create function public.read_lesson_notifications(qid uuid, through_time timestamptz)
returns void language sql security definer set search_path='' as $$
  update public.lesson_questions q set answer_read_at=now()
  where q.author_id=auth.uid() and q.answered_at<=through_time
    and q.answer_read_at is null and (qid is null or q.id=qid) and public.can_open_lesson(q.lesson_id)
$$;
revoke all on function public.my_lesson_notifications(),public.lesson_unread_count(),public.read_lesson_notifications(uuid,timestamptz) from public,anon;
grant execute on function public.my_lesson_notifications(),public.lesson_unread_count(),public.read_lesson_notifications(uuid,timestamptz) to authenticated;
commit;
