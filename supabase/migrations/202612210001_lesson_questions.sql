begin;
create table public.lesson_questions (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  question text not null check (char_length(question) between 1 and 2000 and question ~ '[^[:space:]]'),
  answer text check (char_length(answer) between 1 and 5000 and answer ~ '[^[:space:]]'),
  shared boolean not null default false check (not shared or answer is not null),
  created_at timestamptz not null default now(),
  revision integer not null default 0
);
create index lesson_questions_by_lesson on public.lesson_questions(lesson_id,created_at desc);
alter table public.lesson_questions enable row level security;
revoke all on public.lesson_questions from public,anon,authenticated;
grant insert(lesson_id,question) on public.lesson_questions to authenticated;
create policy ask_lesson on public.lesson_questions for insert to authenticated
  with check (author_id = auth.uid() and public.can_open_lesson(lesson_id));

-- Return no student identifiers or names to classmates.
create function public.lesson_inbox(lid uuid default null)
returns table(id uuid,lesson text,course text,author text,mine boolean,question text,
              answer text,shared boolean,created_at timestamptz,revision integer)
language sql stable security definer set search_path='' as $$
  select q.id,l.title,c.title,case when public.is_admin() then p.name end,
         q.author_id=auth.uid(),q.question,q.answer,q.shared,q.created_at,q.revision
  from public.lesson_questions q
  join public.lessons l on l.id=q.lesson_id
  join public.courses c on c.id=l.course_id
  left join public.profiles p on p.id=q.author_id
  where (lid is null or q.lesson_id=lid)
    and (public.is_admin() or (lid is not null and public.can_open_lesson(lid)
      and (q.author_id=auth.uid() or q.shared)))
  order by q.created_at desc,q.id
$$;

create function public.answer_lesson_question(qid uuid, response text, publish boolean, expected_revision integer)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.is_admin() then raise exception 'Admin required'; end if;
  update public.lesson_questions set answer=btrim(response), shared=publish, revision=revision+1
    where id=qid and revision=expected_revision and response is not null;
  if not found then raise exception 'Question changed. Refresh and try again.'; end if;
end $$;
revoke all on function public.lesson_inbox(uuid), public.answer_lesson_question(uuid,text,boolean,integer) from public,anon;
grant execute on function public.lesson_inbox(uuid), public.answer_lesson_question(uuid,text,boolean,integer) to authenticated;
commit;
