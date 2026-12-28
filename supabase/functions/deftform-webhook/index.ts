import { reply, service } from '../_shared/common.ts';
import { manyreach } from '../_shared/manyreach.ts';

function splitName(fullName: string) {
  const cleaned = fullName.trim().slice(0, 160);
  if (!cleaned) return { firstName: '', lastName: '' };
  const parts = cleaned.split(/\s+/);
  return { firstName: parts[0] || '', lastName: parts.slice(1).join(' ') };
}

async function syncLeadToManyReach(
  client: any,
  lead: { email: string; name: string; phone: string | null; visitorKey: string },
) {
  // Never throw out of this helper so a ManyReach outage never drops a Deftform lead.
  if (!Deno.env.get('MANYREACH_API_KEY')?.trim()) return;
  const { firstName, lastName } = splitName(lead.name);
  const now = new Date().toISOString();
  try {
    const { data: existing } = await client
      .from('marketing_contacts')
      .select('id,unsubscribed,suppressed,marketing_consent,sync_status,sync_attempts')
      .eq('email', lead.email)
      .maybeSingle();

    if (existing?.unsubscribed || existing?.suppressed) {
      await client.from('marketing_audit_logs').insert({
        action: 'deftform.manyreach_skipped_suppressed',
        entity_type: 'contact',
        entity_id: lead.email,
        detail: { visitorKey: lead.visitorKey },
      });
      return;
    }

    await client.from('marketing_contacts').upsert(
      {
        email: lead.email,
        first_name: firstName || null,
        last_name: lastName || null,
        source_type: 'workshop_registration',
        source_ref_id: lead.visitorKey,
        course_name: '3D Printing Millionaire',
        enrollment_status: 'prospect',
        workshop_status: 'registered',
        marketing_consent: existing ? Boolean(existing.marketing_consent) : true,
        registration_date: now,
        sync_status: existing?.sync_status || 'pending',
        updated_at: now,
      },
      { onConflict: 'email' },
    );

    const { data: auto } = await client
      .from('marketing_automations')
      .select('key,enabled,manyreach_campaign_id,enrolled_count')
      .eq('key', 'workshop_intro')
      .maybeSingle();

    if (!auto?.enabled || !auto?.manyreach_campaign_id) return;

    const { data: already } = await client
      .from('marketing_automation_enrollments')
      .select('id')
      .eq('automation_key', 'workshop_intro')
      .eq('email', lead.email)
      .maybeSingle();
    if (already) return;

    await manyreach.bulkAddProspects(
      [
        {
          email: lead.email,
          firstName: firstName || undefined,
          lastName: lastName || undefined,
          phone: lead.phone || undefined,
          custom1: '3D Printing Millionaire',
          custom2: 'prospect',
          custom3: 'registered',
          custom4: now.slice(0, 10),
          custom5: 'workshop_registration',
        },
      ],
      { campaignId: Number(auto.manyreach_campaign_id), addOnlyIfNew: true },
    );

    const { error: insErr } = await client.from('marketing_automation_enrollments').insert({
      automation_key: 'workshop_intro',
      email: lead.email,
      manyreach_campaign_id: Number(auto.manyreach_campaign_id),
    });
    if (insErr && insErr.code !== '23505') throw insErr;

    await client
      .from('marketing_contacts')
      .update({
        sync_status: 'synced',
        last_synced_at: now,
        last_sync_error: null,
        updated_at: now,
      })
      .eq('email', lead.email);

    await client
      .from('marketing_automations')
      .update({
        enrolled_count: (auto.enrolled_count || 0) + 1,
        last_run_at: now,
        updated_at: now,
      })
      .eq('key', 'workshop_intro');

    await client.from('marketing_audit_logs').insert({
      action: 'deftform.manyreach_enrolled',
      entity_type: 'campaign',
      entity_id: String(auto.manyreach_campaign_id),
      detail: { email: lead.email, visitorKey: lead.visitorKey },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'ManyReach enrollment failed';
    try {
      await client
        .from('marketing_contacts')
        .update({
          sync_status: 'failed',
          last_sync_error: message.slice(0, 300),
          updated_at: now,
        })
        .eq('email', lead.email);
      await client.from('marketing_audit_logs').insert({
        action: 'deftform.manyreach_failed',
        entity_type: 'contact',
        entity_id: lead.email,
        detail: { error: message.slice(0, 300), visitorKey: lead.visitorKey },
      });
    } catch {
      // Never crash webhook response
    }
  }
}

export async function handle(req: Request, db = service) {
  if (req.method !== 'POST') return reply({}, 405);
  const secret = Deno.env.get('DEFTFORM_WEBHOOK_SECRET');
  const form = Deno.env.get('DEFTFORM_FORM_ID');
  if (!secret || !form) return reply({}, 503);
  const signature = req.headers.get('X-Deftform-Signature-256') || '';
  if (!/^sha256=[a-f0-9]{64}$/.test(signature)) return reply({}, 401);
  const raw = await req.arrayBuffer();
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const bytes = Uint8Array.from(signature.slice(7).match(/../g)!, (x) => parseInt(x, 16));
  if (!(await crypto.subtle.verify('HMAC', key, bytes, raw))) return reply({}, 401);
  let event;
  try {
    event = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return reply({}, 400);
  }
  if (event?.form_id !== form) return reply({}, 403);
  if (!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(event.id) || !Array.isArray(event.data))
    return reply({}, 422);
  const fields = event.data.flat(2).filter((f: any) => typeof f?.response === 'string');
  function field(pattern: RegExp) {
    const found = fields.filter((f: any) =>
      [f.custom_key, f.label].some((k) => typeof k === 'string' && pattern.test(k.trim())),
    );
    return found.length === 1 ? found[0].response.trim() : '';
  }
  const email = field(/^(your[ _-]?)?e-?mail([ _-]?address)?$/i).toLowerCase();
  if (email.length > 200 || !/^[-a-z0-9._+%]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email))
    return reply({}, 422);
  const name = field(/^(your[ _-]?)?(full[ _-]?)?name$/i).slice(0, 120);
  const rawPhone = field(
    /^(your[ _-]?)?(whatsapp|mobile|phone|contact)([ _-]?(phone|mobile))?([ _-]?(number|no))?$/i,
  ).replace(/[\s()-]/g, '');
  const phone = /^[6-9]\d{9}$/.test(rawPhone)
    ? '+91' + rawPhone
    : /^\+?[1-9]\d{10,14}$/.test(rawPhone)
      ? '+' + rawPhone.replace(/^\+/, '')
      : null;
  const choices = event.data.flat(2).filter((f: any) => f?.custom_key === 'whatsapp_opt_in');
  const answer = choices.length === 1 ? choices[0].response : null;
  const choice = Array.isArray(answer) && answer.length === 1 ? answer[0] : answer;
  const optIn =
    !!phone &&
    (choice === true || (typeof choice === 'string' && /^(yes|true|1|on)$/i.test(choice.trim())));
  // An absent phone or opt-in never blocks the email receipt.
  const client = db();
  const { error } = await client.from('crm_leads').upsert(
    {
      visitor_key: event.id,
      name: name || null,
      email,
      source: 'deftform',
      stage: 'submitted',
      phone,
      whatsapp_opt_in: optIn,
      submitted_at: new Date().toISOString(),
    },
    { onConflict: 'visitor_key', ignoreDuplicates: true },
  );
  if (error) return reply({}, 503);
  await syncLeadToManyReach(client, { email, name, phone, visitorKey: event.id });
  return reply({ received: true });
}
if (import.meta.main) Deno.serve((req) => handle(req));
