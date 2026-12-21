# Email and WhatsApp delivery

## Enquiry receipts

Apply migration 202612190011_immediate_receipts.sql after the enquiry schema and Vault setup. Keep enquiry-schedule.sql active. The new trigger wakes the existing enquiry worker after commit. Both paths use claim_enquiry_receipts with row locking. To revert immediate sends, drop trigger immediate_receipt on public.communication_outbox. Apply 20261219151000_smtp_receipts.sql for one receipt per distinct submission, even at the same address. The receipt worker also handles standard checkout emails.

For hosted payment welcome messages, deploy hosted-worker and run hosted-schedule.sql after configuring its HTTPS origin, SMTP and Vault secrets. This is independent of Supabase Auth emails.

## TurboDev incoming webhook

The app posts to a private incoming workflow URL. This is a proposed mapping. Verify the account supports inbound JSON, approved WhatsApp templates and event ID deduplication before enabling. Do not use an outgoing callback URL.

1. In Deftform use a phone field with custom key `phone` and an unchecked WhatsApp consent field with custom key `whatsapp_opt_in` and value `Yes`. The consent text should cover both enquiry and payment messages. Indian ten-digit mobile numbers gain +91. International users should supply the country code.
2. Map `phone`, `message`, `brand`, `event` and `event_id` in the receiving workflow. Route `enquiry.submitted`, `payment.verified` and `crm.message` separately. Use event_id for deduplication across retries. The worker sends no API key or login tokens.
3. Deploy the updated automation-worker and deftform-webhook, apply 202612190012_whatsapp_webhooks.sql, and check for old queued WhatsApp jobs before enabling. Only a paid order with a gateway payment ID and matching latest submitted email and phone qualifies. Browser redirects do not create orders.
4. Set TURBODEV_WEBHOOK_URL privately in Edge secrets and .env.local. Keep TURBODEV_PAYLOAD_CONFIRMED=false until mapping and queued recipients are reviewed. Then set true in Edge secrets and run supabase/whatsapp-schedule.sql with the existing Vault worker credentials. Cron checks every minute. Do not upload the entire local env.
5. Verify a controlled opt-in test and a verified test payment in the provider logs and on the phone. A sent row means webhook acceptance only. Review interrupted processing jobs against the provider before replaying them.

Run `deno test --allow-env --node-modules-dir=none --no-lock tests/turbodev.deno.ts` for simulated delivery.

## Lesson replies
Apply 202612210003_lesson_notifications.sql after lesson_questions. A first answer queues one email to the question author's confirmed account address in the same transaction. The idempotency key uses the existing SMTP queue prefix followed by lesson-answer and the question UUID. The scheduled course-enquiry-receipts worker handles delivery and retries. Email content excludes the question and answer. Students sign in and open Notifications to read the reply.

The inbox reads only the viewer's own accessible questions. Answer edits reset the unread flag. Visibility changes do not send mail or reset read status. The student workspace refreshes on focus and every 30 seconds while visible. Run tests/lesson-questions.sql in a seeded test project for a rolled-back integration check. It does not send email.
