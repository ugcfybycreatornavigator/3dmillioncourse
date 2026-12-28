import nodemailer from 'npm:nodemailer@7';
import { brandedEmail, sender } from '../_shared/email-brand.ts';
import { service, reply, same } from '../_shared/common.ts';

async function sendEmail(destination: string, subject: string, body: string) {
  const host = Deno.env.get('SMTP_HOST'),
    pass = Deno.env.get('SMTP_PASSWORD') || Deno.env.get('SMTP_PASS');
  const address = Deno.env.get('SMTP_FROM_EMAIL') || Deno.env.get('SMTP_FROM');
  const user = Deno.env.get('SMTP_USER') || address;
  if (!host || !user || !pass || !address) throw Error('SMTP not configured');
  const port = Number(Deno.env.get('SMTP_PORT') || 465);
  if (!Number.isInteger(port) || port < 1 || port > 65535 || port === 25 || port === 587)
    throw Error(
      'Use an allowed SMTP port (typically TLS 465 or alternative 2587); Supabase Edge blocks 25 and 587',
    );
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: true,
    auth: { user, pass },
    connectionTimeout: 8000,
    socketTimeout: 15000,
  });
  await transporter.sendMail({
    from: sender(address),
    to: [{ name: '', address: destination }],
    subject,
    text: body,
  });
}
function turboConfig() {
  const endpoint = Deno.env.get('TURBODEV_WEBHOOK_URL')?.trim();
  if (!endpoint || Deno.env.get('TURBODEV_PAYLOAD_CONFIRMED') !== 'true')
    throw Error('Webhook disabled');
  const url = new URL(endpoint);
  if (url.protocol !== 'https:' || url.username || url.password || url.hash)
    throw Error('Invalid webhook URL');
  return url;
}
async function sendWhatsapp(job: {
  id: string;
  destination: string;
  body: string;
  idempotency_key: string;
}) {
  const event = job.idempotency_key.startsWith('paid-whatsapp:')
    ? 'payment.verified'
    : job.idempotency_key.startsWith('lead-ack-whatsapp:')
      ? 'enquiry.submitted'
      : 'crm.message';
  const response = await fetch(turboConfig(), {
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': job.id },
    body: JSON.stringify({
      event,
      event_id: job.id,
      phone: job.destination,
      message: job.body,
      brand: '3dmillionaire',
    }),
  });
  const result = await response.text();
  if (!response.ok) throw Error('TurboDev delivery rejected: ' + response.status);
  if (response.headers.get('content-type')?.includes('text/html'))
    throw Error('Unexpected webhook page');
  if (result && response.headers.get('content-type')?.includes('json')) {
    const data = JSON.parse(result);
    if (
      data?.success === false ||
      data?.error ||
      ['failed', 'rejected', 'error'].includes(data?.status)
    )
      throw Error('TurboDev rejected message');
  }
}
Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);
  const secret = Deno.env.get('AUTOMATION_WORKER_SECRET');
  if (!secret || !same(req.headers.get('x-worker-secret') || '', secret))
    return reply({ error: 'Unauthorized' }, 401);
  const db = service();
  const scope = new URL(req.url).searchParams.get('scope');
  if (scope === 'whatsapp') {
    try {
      turboConfig();
    } catch {
      return reply({ paused: true, reason: 'TurboDev configuration required' }, 503);
    }
  }
  if (
    new URL(req.url).searchParams.get('scope') === 'enquiry' &&
    !Deno.env.get('SMTP_PASSWORD') &&
    !Deno.env.get('SMTP_PASS')
  ) {
    return reply({ paused: true, reason: 'SMTP configuration required' }, 503);
  }
  const { data: jobs, error } =
    scope === 'whatsapp'
      ? await db.rpc('claim_whatsapp_jobs')
      : scope === 'enquiry'
        ? await db.rpc('claim_enquiry_receipts')
        : await db.rpc('claim_communication_jobs', { batch_size: 15 });
  if (error) return reply({ error: 'Unable to claim jobs' }, 500);
  const results = [];
  for (const job of jobs || []) {
    try {
      if (job.channel === 'email') {
        const mail = brandedEmail(job.subject || '', job.body);
        job.subject = mail.subject;
        job.body = mail.text;
        await sendEmail(job.destination, mail.subject, mail.text);
      } else {
        const { data: lead, error: lookup } = await db
          .from('crm_leads')
          .select('phone,whatsapp_opt_in')
          .eq('id', job.lead_id)
          .maybeSingle();
        if (lookup) throw lookup;
        if (!lead?.whatsapp_opt_in || lead.phone !== job.destination) {
          await db
            .from('communication_outbox')
            .update({ status: 'dead', last_error: 'No current consent for destination' })
            .eq('id', job.id);
          results.push({ id: job.id, status: 'dead' });
          continue;
        }
        if (job.order_id) {
          const { data: order, error: orderError } = await db
            .from('orders')
            .select('status')
            .eq('id', job.order_id)
            .maybeSingle();
          if (orderError) throw orderError;
          if (order?.status !== 'paid') {
            await db
              .from('communication_outbox')
              .update({ status: 'dead', last_error: 'Order no longer paid' })
              .eq('id', job.id);
            results.push({ id: job.id, status: 'dead' });
            continue;
          }
        }
        await sendWhatsapp(job);
      }
      const { error: upError } = await db
        .from('communication_outbox')
        .update({ status: 'sent', sent_at: new Date().toISOString(), last_error: null })
        .eq('id', job.id);
      if (upError) throw upError;
      if (job.lead_id)
        await db
          .from('crm_messages')
          .insert({
            lead_id: job.lead_id,
            channel: job.channel,
            destination: job.destination,
            subject: job.subject || null,
            body: job.body,
            status: 'sent',
          });
      results.push({ id: job.id, status: 'sent' });
    } catch (e) {
      const attempts = job.attempts || 1,
        dead = attempts >= 5,
        delay = Math.min(24 * 3600, Math.pow(2, attempts) * 60);
      await db
        .from('communication_outbox')
        .update({
          status: dead ? 'dead' : 'queued',
          last_error: 'Delivery failed',
          run_after: new Date(Date.now() + delay * 1000).toISOString(),
        })
        .eq('id', job.id);
      results.push({ id: job.id, status: dead ? 'dead' : 'queued' });
    }
  }
  return reply({ processed: results.length, results });
});
