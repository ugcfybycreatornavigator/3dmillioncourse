begin;
-- pg_net starts the request after commit. Cron still picks up missed requests.
create or replace function public.wake_enquiry_worker() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  endpoint text;
  token text;
begin
  select decrypted_secret into endpoint from vault.decrypted_secrets where name='hosted_project_url';
  select decrypted_secret into token from vault.decrypted_secrets where name='hosted_worker_secret';
  if endpoint ~ '^https://[a-z0-9]+[.]supabase[.]co/?$' and length(token)>0 then
    perform net.http_post(
      url:=rtrim(endpoint,'/')||'/functions/v1/automation-worker?scope=enquiry',
      headers:=jsonb_build_object('Content-Type','application/json','x-worker-secret',token),
      body:='{}'::jsonb,timeout_milliseconds:=120000);
  end if;
  return new;
exception when others then
  raise warning 'Receipt dispatch deferred to cron (%)',sqlstate;
  return new;
end $$;
revoke all on function public.wake_enquiry_worker() from public,anon,authenticated;
drop trigger if exists immediate_receipt on public.communication_outbox;
create trigger immediate_receipt after insert on public.communication_outbox
for each row when (new.channel='email' and new.status='queued' and new.run_after<=now()
  and (new.idempotency_key like 'enquiry-receipt:%' or new.idempotency_key like 'order-enrolled-email:%'))
execute function public.wake_enquiry_worker();
commit;
