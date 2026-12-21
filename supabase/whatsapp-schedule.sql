-- Opt in only AFTER deploying automation-worker with scope=whatsapp,
-- confirming the payload and reviewing queued WhatsApp recipients.
begin;
create or replace function public.claim_whatsapp_jobs() returns setof public.communication_outbox
language sql set search_path=public as $$
 update communication_outbox q set status='processing',claimed_at=now(),attempts=q.attempts+1
 where q.id in (select id from communication_outbox where status='queued' and run_after<=now()
 and channel='whatsapp' order by run_after limit 5 for update skip locked) returning q.*;
$$;
revoke execute on function public.claim_whatsapp_jobs() from public,anon,authenticated;
grant execute on function public.claim_whatsapp_jobs() to service_role;
select cron.schedule('course-whatsapp','* * * * *',$$
 select net.http_post(
 url:=(select decrypted_secret from vault.decrypted_secrets where name='hosted_project_url')||'/functions/v1/automation-worker?scope=whatsapp',
 headers:=jsonb_build_object('Content-Type','application/json','x-worker-secret',(select decrypted_secret from vault.decrypted_secrets where name='hosted_worker_secret')),
 body:='{}'::jsonb,timeout_milliseconds:=120000)
 where exists(select 1 from public.communication_outbox where status='queued' and channel='whatsapp' and run_after<=now())
$$);
notify pgrst,'reload schema';
commit;
