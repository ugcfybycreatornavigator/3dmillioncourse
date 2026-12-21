begin;
-- The Deftform submission UUID is unique on crm_leads.visitor_key.
-- Replays of the same submission must never produce a second receipt.
create or replace function public.queue_enquiry_receipt() returns trigger
language plpgsql set search_path=public as $$
declare recipient text:=lower(trim(new.email));
begin
 if new.submitted_at is null then return new; end if;
 if tg_op='UPDATE' and old.submitted_at is not distinct from new.submitted_at then return new; end if;
 if recipient is null or recipient !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+[.][a-z]{2,}$' then
   raise exception 'Invalid recipient';
 end if;
 insert into communication_outbox(lead_id,channel,destination,subject,body,idempotency_key)
 values(new.id,'email',recipient,'3dmillionaire | We received your course enquiry',
 E'Hello,\n\nThanks for your interest in 3D Printing Millionaire. We received your enquiry and our team will follow up with you.\n\nThis email confirms your enquiry only. It does not confirm payment or enrollment.\n\nBest,\nTeam 3dmillionaire',
 'enquiry-receipt:'||new.id) on conflict(idempotency_key) do nothing;
 return new;
end $$;

-- The regular checkout queues an order receipt. Hosted sales use their own worker.
create or replace function public.claim_enquiry_receipts() returns setof public.communication_outbox
language sql set search_path=public as $$
 update communication_outbox q set status='processing',claimed_at=now(),attempts=q.attempts+1
 where q.id in (select id from communication_outbox where status='queued' and run_after<=now()
 and channel='email' and (idempotency_key like 'enquiry-receipt:%' or idempotency_key like 'order-enrolled-email:%')
 order by run_after limit 5 for update skip locked) returning q.*;
$$;
commit;
