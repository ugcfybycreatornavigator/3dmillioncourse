# 3D Printing Millionaire hosted payments

**PARTIAL · production blocked.** Local implementation only. No remote migration, deployment, payment, or email delivery. Do not send buyers to a live page yet.

## Integration

Deploy the Vite build with SPA routing, including the payment routes in dist/.htaccess on Apache-compatible hosting. Merge those rules into any existing server configuration. Use the same canonical HTTPS origin as the landing page for both redirects.

1. Set the Deftform after-submission redirect to /payment/start on that origin. The route opens the configured hosted Razorpay page, including when the redirect lands inside the embedded form.
2. Set the Razorpay Payment Page success redirect to /thank-you on that origin. The previous /payment-success route also works.
3. Use /payment-failed for any supported failure return. While the buyer stays on the hosted page, Razorpay controls retry. Never route a failed webhook directly to the browser.
4. Test a successful checkout, a decline and a retry in test mode. Confirm the signed webhook, single enrollment and received email independently. No browser redirect proves payment.

Existing guest checkout creates an internal order in paise and uses finalize_payment. That RPC also enqueues its own confirmation. The hosted path deliberately uses a separate transaction to avoid sending two confirmations. It uses the existing auth.users profile trigger, orders, enrollments, course access checks, admin membership and /reset route. Course URL is derived from the HTTPS origin and /app/learn/{course UUID}. Existing verified accounts retain their credentials. New accounts get a random inaccessible password, unconfirmed email and a server-generated recovery link. Unverified accounts created elsewhere require review. Supabase Auth operations are outside the SQL transaction. A retry can reuse a managed user after an interrupted insert.

Changed src/main.jsx, src/features/marketing/CourseLandingPage.tsx, supabase/functions/payment-webhook/index.ts, supabase/config.toml and .env.example. Added src/Hosted.jsx, supabase/functions/_shared/{check,hosted,welcome}.ts, hosted-admin and hosted-worker functions, supabase/migrations/202612190006_hosted.sql, supabase/hosted-schedule.sql, tests/hosted.test.js, scripts/{check-hosted,test-hosted-db}.mjs and this report.

The webhook authenticates the raw text before recording event IDs. Missing event IDs use a signed digest. Failed provider requests return 500 for redelivery. Failed and unresolved payments have no grant. The current adapter accepts only a matching top-level payment_page_id on a freshly fetched payment or associated order. This is a candidate mapping, NOT a confirmed Razorpay API contract. No notes, amounts or redirects prove page ownership. Missing provider evidence, missing order, missing required buyer information or disabled evidence gate means review. Name extraction supports notes.name, notes.full_name and notes["Full Name"]. Confirm actual field names in Test Mode. If the provider omits the association, keep the gate off and implement a provider-supported authenticated mapping before launch. Do not enable by guessing. Admin reconciliation repeats the same checks and cannot override missing evidence.

Payments panel shows the latest 100 hosted records, enrollment, attempts and status. Reconcile by payment ID, including missed webhooks. Retry/resend is audited and limited per payment to once in 15 minutes. Check provider logs before resending ambiguous deliveries. The worker processes one job per minute, retries temporary failures up to five attempts, and moves uncertain sends or abandoned leases to review. SMTP acceptance does not guarantee inbox delivery. Monitor hosted_history, hosted_sales and cron execution. No remote secret values inspected.

## Verification

- COMPLETE locally: npm run build, Deno check of all three functions with --node-modules-dir=none --no-lock. No standalone lint or app typecheck scripts. npm test 89 pass, one pre-existing integrity failure because .env.local exists. Never package this file.
- Local fixtures: 12 hosted tests cover valid verification inputs, failed/pending status, mismatched payment, amount, page, missing evidence, currency, refund, missing email, escaped new/existing mail. Real handler returned 401 for invalid signature.
- Isolated PGlite with reduced schema: rollback, new managed and existing confirmed user rows, duplicate calls, late failure, enrollment uniqueness, lease exclusion, stale send review, authenticated role denial passed. Run node scripts/test-hosted-db.mjs /absolute/path/to/temp-project with @electric-sql/pglite installed there. Single connection serializes submissions. Multi-session concurrency and hosted RLS NOT TESTED.
- Chrome 390 and 1400: confirmation refresh made zero POSTs, login/contact/home destinations present, fixture email fit both widths. Gmail and Outlook NOT TESTED.
- SMTP TLS 465 verification returned EAUTH. No send attempted. Worker retries, actual admin resend, expiration, mailbox ownership, password setup, existing sign-in, course authorization, browser-close fulfillment, provider duplicate deliveries and full journey NOT TESTED externally.

## Remaining configuration and deployment checklist

1. In staging publish the intended paid course with the correct INR price in paise. Public catalog returned no rows. Set VITE_LANDING_COURSE_ID and server COURSE_ID to its UUID. Set VITE_RAZORPAY_PAYMENT_PAGE_URL and server RAZORPAY_PAYMENT_PAGE_ID to the same Test Mode page. Require full name, email and phone. Confirm fixed amount. Configure the success redirect to the HTTPS site /payment-success.
2. Supply matching Test Mode RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET privately. Set APP_URL to the HTTPS site origin, allow its /reset URL in Supabase Auth and check recovery expiry. Local APP_ORIGIN lacks HTTPS. Correct SMTP_USER / SMTP_PASSWORD or SMTP_PASS and verify sender authorization. Existing host, port 465 and sender were populated. Use implicit TLS. Optional SMTP_REPLY_TO. Set a strong random AUTOMATION_WORKER_SECRET. Supabase supplies SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in deployed functions. Keep HOSTED_PAGE_EVIDENCE_VERIFIED=false. Run node --env-file=.env.local scripts/check-hosted.mjs for local validation.
3. Verify the linked target and migration history. Apply only the reviewed hosted migration after existing schema and migrations. Enable pg_cron and pg_net. In Vault add hosted_project_url (Supabase origin without trailing slash) and hosted_worker_secret (same worker secret). Run supabase/hosted-schedule.sql once. Use a private server-only secrets file outside the repository. Deploy the frontend with only public VITE settings through the existing hosting pipeline.

```sh
npx supabase migration list --linked
psql "$STAGING_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/202612190006_hosted.sql
psql "$STAGING_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/hosted-schedule.sql
npx supabase secrets set --env-file /secure/path/hosted-server.env
npx supabase functions deploy hosted-worker --no-verify-jwt
npx supabase functions deploy hosted-admin
npx supabase functions deploy payment-webhook --no-verify-jwt
npm run build
```

4. Configure Razorpay Test Mode webhook for payment.captured, payment.failed, refund.processed and payment.dispute.created. Endpoint derived from local public Supabase URL is https://xaroqgitmgxhfkpwejyi.supabase.co/functions/v1/payment-webhook . Confirm project before use. Use the staging equivalent for a separate staging project. Preserve existing webhook subscriptions.
5. Use a designated test mailbox and a second unrelated page with the same amount. Inspect signed events and authenticated payment and order responses privately. Only after proving the association and testing negative cases enable HOSTED_PAGE_EVIDENCE_VERIFIED in staging and reconcile the test payment. Verify the remaining external scenarios above, including a closed browser and duplicate delivery, before production approval.
