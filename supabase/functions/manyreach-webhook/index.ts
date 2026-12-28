import { cors, reply, same, service } from '../_shared/common.ts';

const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

function clean(value: unknown, max = 300): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function extractEmail(payload: any): string {
  const candidates = [
    payload?.email,
    payload?.prospect?.email,
    payload?.data?.email,
    payload?.data?.prospect?.email,
    payload?.recipient,
  ];
  for (const c of candidates) {
    const email = clean(c, 256).toLowerCase();
    if (EMAIL_RE.test(email)) return email;
  }
  return '';
}

function extractEventType(payload: any): string {
  return clean(
    payload?.event ||
      payload?.eventType ||
      payload?.type ||
      payload?.action ||
      payload?.data?.event ||
      'unknown',
    100,
  ).toLowerCase();
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method === 'GET') {
    return reply({ ok: true, service: 'manyreach-webhook' }, 200);
  }
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);

  // Optional shared-secret check if MANYREACH_WEBHOOK_SECRET is configured
  const expectedSecret = Deno.env.get('MANYREACH_WEBHOOK_SECRET')?.trim();
  if (expectedSecret) {
    const url = new URL(req.url);
    const provided =
      req.headers.get('x-webhook-secret') ||
      req.headers.get('x-manyreach-signature') ||
      url.searchParams.get('secret') ||
      '';
    if (!same(provided, expectedSecret)) {
      return reply({ error: 'Invalid webhook secret' }, 401);
    }
  }

  let payload: any = {};
  try {
    payload = await req.json();
  } catch {
    return reply({ error: 'Invalid JSON payload' }, 400);
  }

  const eventType = extractEventType(payload);
  const email = extractEmail(payload);
  const db = service();

  // Ping / test webhook support
  if (!email && (eventType === 'test' || eventType === 'ping' || payload?.test === true)) {
    await db.from('marketing_audit_logs').insert({
      action: 'webhook.test',
      entity_type: 'webhook',
      detail: { eventType },
    });
    return reply({ received: true, eventType, test: true }, 200);
  }

  if (email) {
    if (/unsub|opt.?out/.test(eventType)) {
      await db
        .from('marketing_contacts')
        .update({
          unsubscribed: true,
          marketing_consent: false,
          suppression_reason: `ManyReach webhook: ${eventType}`,
          updated_at: new Date().toISOString(),
        })
        .eq('email', email);
    } else if (/bounce|spam|complaint|blacklist/.test(eventType)) {
      await db
        .from('marketing_contacts')
        .update({
          suppressed: true,
          suppression_reason: `ManyReach webhook: ${eventType}`,
          updated_at: new Date().toISOString(),
        })
        .eq('email', email);
    }
  }

  await db.from('marketing_audit_logs').insert({
    action: `webhook.${eventType || 'event'}`,
    entity_type: 'webhook',
    entity_id: email || null,
    detail: {
      eventType,
      campaignId: payload?.campaignId || payload?.campaign_id || null,
      prospectId: payload?.prospectId || payload?.prospect_id || null,
    },
  });

  return reply({ received: true, eventType, email: email || null }, 200);
});
