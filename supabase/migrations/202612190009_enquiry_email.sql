begin;
grant select,insert,update on public.crm_leads,public.communication_outbox to service_role;
grant insert on public.crm_messages to service_role;

create function public.queue_enquiry_receipt() returns trigger language plpgsql set search_path=public as $$
declare recipient text:=lower(trim(new.email));
begin
 if new.submitted_at is null then return new; end if;
 if tg_op='UPDATE' and old.submitted_at is not distinct from new.submitted_at then return new; end if;
 if recipient is null or recipient !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+[.][a-z]{2,}$' then
   raise exception 'Invalid recipient';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(recipient,0));
 if exists(select 1 from communication_outbox where destination=recipient
   and idempotency_key like 'enquiry-receipt:%' and created_at>now()-interval '15 minutes')
 then return new; end if;
 insert into communication_outbox(lead_id,channel,destination,subject,body,idempotency_key)
 values(new.id,'email',recipient,'We received your course enquiry',
 E'Hello,\n\nThanks for your interest in 3D Printing Millionaire. We received your enquiry and our team will follow up with you.\n\nThis confirms your enquiry only. No payment or enrollment is required to ask a question.\n\nBest,\nTeam 3D Printing Millionaire',
 'enquiry-receipt:'||new.id) on conflict(idempotency_key) do nothing;
 return new;
end $$;
revoke execute on function public.queue_enquiry_receipt() from public,anon,authenticated;
create trigger enquiry_receipt after insert or update of submitted_at on public.crm_leads
 for each row execute function public.queue_enquiry_receipt();

create function public.claim_enquiry_receipts() returns setof public.communication_outbox
language sql set search_path=public as $$
 update communication_outbox q set status='processing',claimed_at=now(),attempts=q.attempts+1
 where q.id in (select id from communication_outbox where status='queued' and run_after<=now()
 and channel='email' and idempotency_key like 'enquiry-receipt:%'
 order by run_after limit 5 for update skip locked) returning q.*;
$$;
revoke execute on function public.claim_enquiry_receipts() from public,anon,authenticated;
grant execute on function public.claim_enquiry_receipts() to service_role;
notify pgrst,'reload schema';
commit;
