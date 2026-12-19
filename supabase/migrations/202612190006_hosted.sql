begin;
alter table public.payment_webhook_events add column if not exists payment_id text;
create table public.hosted_sales(
 payment_id text primary key, order_id text, state text default 'review', reason text,
 email text,name text,phone text,amount bigint,currency text,paid_at timestamptz,
 course_id uuid references public.courses, student uuid, updated_at timestamptz default now(),
 mail text, attempts int default 0, tries int default 0, next_try timestamptz default now(),
 last_attempt timestamptz, mail_error text, message_id text, lease uuid, resent_at timestamptz);
create table public.hosted_history(
 id bigint generated always as identity primary key, payment_id text, actor uuid, action text,
 created_at timestamptz default now(), detail text);
alter table public.hosted_sales enable row level security;
alter table public.hosted_history enable row level security;
revoke all on public.hosted_sales,public.hosted_history from public,anon,authenticated;
grant all on public.hosted_sales,public.hosted_history to service_role;

create function public.hosted_user(address text) returns table(uid uuid,confirmed boolean,managed boolean)
language sql security definer set search_path='' as $$
 select id,email_confirmed_at is not null,coalesce(raw_app_meta_data->>'hosted_student'='true',false)
 from auth.users where lower(email)=lower(address) and deleted_at is null
$$;

create function public.hosted_commit(x jsonb) returns void language plpgsql set search_path=public as $$
declare s hosted_sales; p text:=x->>'payment_id'; u uuid:=(x->>'student')::uuid; c uuid:=(x->>'course_id')::uuid;
begin
 insert into hosted_sales(payment_id) values(p) on conflict do nothing;
 select * into s from hosted_sales where payment_id=p for update;
 if s.state in ('refunded','disputed','blocked') then return; end if;
 if x->>'state' in ('disputed','refunded','blocked') then
   update hosted_sales set state=x->>'state',reason=x->>'reason',mail=case when mail='accepted' then mail else 'review' end,updated_at=now() where payment_id=p;
   return;
 end if;
 if s.state='paid' then return; end if;
 update hosted_sales set state=x->>'state',reason=x->>'reason',order_id=x->>'order_id',
 amount=(x->>'amount')::bigint,currency=x->>'currency',paid_at=(x->>'paid_at')::timestamptz,
 email=x->>'email',name=x->>'name',phone=x->>'phone',course_id=c,student=u,updated_at=now() where payment_id=p;
 if x->>'state'='paid' then
  perform 1 from courses where id=c and published and price=(x->>'amount')::int and price>0 for share;
  if not found or x->>'currency' is distinct from 'INR' or not exists(select 1 from hosted_user(x->>'email') where uid=u and (confirmed or managed)) then raise exception 'Purchase changed'; end if;
  insert into orders(user_id,course_id,gateway_order_id,gateway_payment_id,amount,status,buyer_email,buyer_name,buyer_phone)
   values(u,c,x->>'order_id',p,(x->>'amount')::int,'paid',x->>'email',x->>'name',x->>'phone');
  insert into enrollments(user_id,course_id) values(u,c) on conflict do nothing;
  update hosted_sales set mail='pending' where payment_id=p;
 end if;
end $$;

create function public.hosted_take() returns setof public.hosted_sales language plpgsql set search_path=public as $$
begin
 update hosted_sales set mail='review',mail_error='Interrupted send' where mail='processing' and last_attempt<now()-interval '10 minutes';
 return query update hosted_sales set mail='processing',lease=gen_random_uuid(),attempts=attempts+1,tries=tries+1,last_attempt=now()
 where payment_id=(select h.payment_id from hosted_sales h join orders o on o.gateway_payment_id=h.payment_id
 where h.state='paid' and o.status='paid' and h.mail in ('pending','retrying') and h.next_try<=now()
 order by h.next_try limit 1 for update of h skip locked) returning *;
end $$;
create function public.hosted_audit() returns trigger language plpgsql set search_path=public as $$
begin
 insert into hosted_history(payment_id,action,detail) values(new.payment_id,coalesce(new.mail,new.state),coalesce(new.mail_error,new.reason,new.message_id));
 return new;
end $$;
create trigger hosted_log after update on public.hosted_sales for each row execute function public.hosted_audit();
revoke execute on function public.hosted_user(text),public.hosted_commit(jsonb),public.hosted_take(),public.hosted_audit() from public,anon,authenticated;
grant execute on function public.hosted_user(text),public.hosted_commit(jsonb),public.hosted_take() to service_role;
commit;
