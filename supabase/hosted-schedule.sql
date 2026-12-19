-- Run once after configuring Vault, pg_cron and pg_net.
select cron.schedule('hosted-welcome','* * * * *',$$
 select net.http_post(
 url:=(select decrypted_secret from vault.decrypted_secrets where name='hosted_project_url')||'/functions/v1/hosted-worker',
 headers:=jsonb_build_object('Content-Type','application/json','x-worker-secret',(select decrypted_secret from vault.decrypted_secrets where name='hosted_worker_secret')),
 body:='{}'::jsonb,timeout_milliseconds:=60000)
$$);
