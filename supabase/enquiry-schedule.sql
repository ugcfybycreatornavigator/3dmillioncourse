-- Requires pg_cron, pg_net and the same Vault secrets as hosted-schedule.sql.
select cron.schedule('course-enquiry-receipts','* * * * *',$$
 select net.http_post(
 url:=(select decrypted_secret from vault.decrypted_secrets where name='hosted_project_url')||'/functions/v1/automation-worker?scope=enquiry',
 headers:=jsonb_build_object('Content-Type','application/json','x-worker-secret',(select decrypted_secret from vault.decrypted_secrets where name='hosted_worker_secret')),
 body:='{}'::jsonb,timeout_milliseconds:=120000)
$$);
