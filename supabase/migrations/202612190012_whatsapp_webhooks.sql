begin;
-- Only the scoped WhatsApp worker may claim these messages.
create or replace function public.claim_communication_jobs(batch_size int default 15)
returns setof public.communication_outbox language plpgsql security definer set search_path=public as $$
begin
 return query update public.communication_outbox q set status='processing',claimed_at=now(),attempts=q.attempts+1
 where q.id in (select id from public.communication_outbox
  where channel='email' and ((status='queued' and run_after<=now()) or
    (status='processing' and claimed_at<now()-interval '15 minutes'))
  order by run_after limit least(greatest(batch_size,1),50) for update skip locked)
 returning q.*;
end$$;
revoke all on function public.claim_communication_jobs(int) from public,anon,authenticated;
grant execute on function public.claim_communication_jobs(int) to service_role;

create function public.queue_whatsapp_event() returns trigger
language plpgsql set search_path=public as $$
declare recipient public.crm_leads%rowtype;
begin
 if tg_table_name='crm_leads' then
   if new.source='deftform' and new.submitted_at is not null and new.whatsapp_opt_in
      and new.phone ~ '^\+[1-9][0-9]{9,14}$' then
     insert into communication_outbox(lead_id,channel,destination,body,idempotency_key)
     values(new.id,'whatsapp',new.phone,'3dmillionaire: Thanks for your enquiry! We received your form.','lead-ack-whatsapp:'||new.visitor_key)
     on conflict(idempotency_key) do nothing;
   end if;
 elsif new.status='paid' and new.gateway_payment_id is not null then
   -- Match both buyer details. Never infer consent from a payment.
   select * into recipient from crm_leads
   where lower(email)=lower(trim(new.buyer_email)) and submitted_at is not null
   order by submitted_at desc limit 1;
   if recipient.whatsapp_opt_in and recipient.phone is not null and
     regexp_replace(recipient.phone,'[^0-9]','','g') =
     (case when new.buyer_phone ~ '^[6-9][0-9]{9}$' then '91'||new.buyer_phone
     else regexp_replace(new.buyer_phone,'[^0-9]','','g') end) then
     insert into communication_outbox(lead_id,order_id,channel,destination,body,idempotency_key)
     values(recipient.id,new.id,'whatsapp',recipient.phone,
      '3dmillionaire: Payment verified. Sign in with your checkout email to access your course at https://3dprintingmillionaire.com/login',
      'paid-whatsapp:'||new.id) on conflict(idempotency_key) do nothing;
   end if;
 end if;
 return new;
exception when others then
 raise warning 'WhatsApp queue failed (%)',sqlstate;
 return new;
end $$;
revoke all on function public.queue_whatsapp_event() from public,anon,authenticated;
create trigger deftform_whatsapp after insert on public.crm_leads
 for each row execute function public.queue_whatsapp_event();
create trigger paid_whatsapp after insert or update of status on public.orders
 for each row when (new.status='paid') execute function public.queue_whatsapp_event();
commit;
