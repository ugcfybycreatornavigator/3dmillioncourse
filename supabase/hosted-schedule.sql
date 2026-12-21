-- Run once after configuring Vault, pg_cron and pg_net.
select cron.schedule('hosted-welcome','* * * * *',$$
 select net.http_post(
 url:=(select decrypted_secret from vault.decrypted_secrets where name='hosted_project_url')||'/functions/v1/hosted-worker',
 headers:=jsonb_build_object('Content-Type','application/json','x-worker-secret',(select decrypted_secret from vault.decrypted_secrets where name='hosted_worker_secret')),
 body:='{}'::jsonb,timeout_milliseconds:=60000)
 where exists(select 1 from public.hosted_sales where state='paid' and
   ((mail in ('pending','retrying') and next_try<=now())
    or (mail='processing' and last_attempt<now()-interval '10 minutes')))
$$);

-- Wake the worker on the paid transition and admin resends. Keep cron for retries.
create or replace function public.wake_hosted_worker() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform net.http_post(
    url:=(select decrypted_secret from vault.decrypted_secrets where name='hosted_project_url')||'/functions/v1/hosted-worker',
    headers:=jsonb_build_object('Content-Type','application/json','x-worker-secret',
      (select decrypted_secret from vault.decrypted_secrets where name='hosted_worker_secret')),
    body:='{}'::jsonb,timeout_milliseconds:=60000);
  return new;
exception when others then
  raise warning 'Welcome dispatch deferred to cron (%)',sqlstate;
  return new;
end $$;
revoke all on function public.wake_hosted_worker() from public,anon,authenticated;
drop trigger if exists immediate_welcome on public.hosted_sales;
create trigger immediate_welcome after update of mail on public.hosted_sales
for each row when (new.state='paid' and new.mail='pending' and old.mail is distinct from new.mail)
execute function public.wake_hosted_worker();
