begin;
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  requester text not null,
  email text,
  subject text not null check (length(subject) between 1 and 140 and subject ~ '[^[:space:]]'),
  category text not null check (category in ('Course access','Video playback','Payments','Account','Tools','Other')),
  status text not null default 'Open' check (status in ('Open','In progress','Resolved')),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index support_owner_recent on public.support_tickets(owner_id, updated_at desc);
create index support_recent on public.support_tickets(updated_at desc);
create table public.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  staff boolean not null,
  body text not null check (length(body) between 1 and 4000 and body ~ '[^[:space:]]'),
  has_image boolean not null,
  created_at timestamptz not null default clock_timestamp()
);
create index support_thread on public.support_messages(ticket_id,created_at);
-- Attachments share the message transaction and are only fetched on demand.
create table public.support_images (
  message_id uuid primary key references public.support_messages(id) on delete cascade,
  jpeg bytea not null check (octet_length(jpeg) between 4 and 2097152 and substring(jpeg from 1 for 3)=decode('ffd8ff','hex'))
);
alter table public.support_tickets enable row level security;
alter table public.support_messages enable row level security;
alter table public.support_images enable row level security;
revoke all on public.support_tickets,public.support_messages,public.support_images from public,anon,authenticated;
grant select on public.support_tickets,public.support_messages to authenticated;
create policy support_owner_staff on public.support_tickets for select to authenticated
 using(owner_id=(select auth.uid()) or (select public.is_admin()));
create policy support_read_thread on public.support_messages for select to authenticated
 using(exists(select 1 from public.support_tickets t where t.id=ticket_id));

create function public.support_image(mid uuid) returns text language sql stable security definer set search_path='' as $$
 select replace(encode(i.jpeg,'base64'), E'\n','') from public.support_images i
 join public.support_messages m on m.id=i.message_id
 join public.support_tickets t on t.id=m.ticket_id
 where i.message_id=mid and (t.owner_id=auth.uid() or public.is_admin())
$$;

create function public.support_send(content text, ticket uuid default null, title text default null,
  topic text default null, image_data text default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  is_staff boolean := false;
  mid uuid;
  owner uuid;
begin
  if actor is null then raise exception 'Sign in required'; end if;
  if image_data is not null and length(image_data)>2796204 then raise exception 'Image too large'; end if;
  if ticket is null then
    insert into public.support_tickets(owner_id,requester,email,subject,category)
      select actor,coalesce(nullif(trim(p.name),''),'Learner'),u.email,trim(title),topic
      from auth.users u left join public.profiles p on p.id=u.id where u.id=actor
      returning id into ticket;
  else
    select owner_id into owner from public.support_tickets where id=ticket for update;
    if not found or (owner<>actor and not coalesce(public.is_admin(),false)) then raise exception 'Ticket unavailable'; end if;
    is_staff := owner<>actor;
    update public.support_tickets set updated_at=clock_timestamp(),
      status=case when is_staff then 'In progress' else 'Open' end where id=ticket;
  end if;
  insert into public.support_messages(ticket_id,staff,body,has_image)
    values(ticket,is_staff,trim(content),image_data is not null) returning id into mid;
  if image_data is not null then
    insert into public.support_images(message_id,jpeg) values(mid,decode(image_data,'base64'));
  end if;
  return ticket;
end $$;

create function public.support_status(ticket uuid, new_status text, expected timestamptz)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not coalesce(public.is_admin(),false) then raise exception 'Admin required'; end if;
  update public.support_tickets set status=new_status,updated_at=clock_timestamp()
    where id=ticket and updated_at=expected;
  if not found then raise exception 'Refresh ticket'; end if;
end $$;
revoke all on function public.support_image(uuid),public.support_send(text,uuid,text,text,text),public.support_status(uuid,text,timestamptz) from public,anon;
grant execute on function public.support_image(uuid),public.support_send(text,uuid,text,text,text),public.support_status(uuid,text,timestamptz) to authenticated;
notify pgrst,'reload schema';
commit;
