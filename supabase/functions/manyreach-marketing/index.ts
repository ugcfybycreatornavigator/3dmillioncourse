import { cors, reply, service, userFor } from '../_shared/common.ts';
import { manyreach, ManyReachError } from '../_shared/manyreach.ts';

const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

function cleanStr(value: unknown, max = 500): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function splitName(fullName: string | null | undefined): { firstName: string; lastName: string } {
  const cleaned = cleanStr(fullName || '', 160);
  if (!cleaned) return { firstName: '', lastName: '' };
  const parts = cleaned.split(/\s+/);
  return {
    firstName: parts[0] || '',
    lastName: parts.slice(1).join(' '),
  };
}

function isValidEmail(email: string): boolean {
  return email.length > 3 && email.length <= 256 && EMAIL_RE.test(email);
}

function toProspectPayload(contact: any) {
  return {
    email: String(contact.email).toLowerCase(),
    firstName: contact.first_name || undefined,
    lastName: contact.last_name || undefined,
    custom1: contact.course_name || undefined,
    custom2: contact.enrollment_status || undefined,
    custom3: contact.workshop_status || undefined,
    custom4: contact.registration_date ? String(contact.registration_date).slice(0, 10) : undefined,
    custom5: contact.source_type || undefined,
  };
}

function filterSegment(contacts: any[], segmentKey: string, customIds: string[] = []) {
  const seen = new Set<string>();
  const customSet = new Set(customIds);
  const eligible: any[] = [];

  for (const c of contacts) {
    const email = String(c.email || '')
      .trim()
      .toLowerCase();
    if (!isValidEmail(email)) continue;
    if (seen.has(email)) continue;
    if (!c.marketing_consent || c.unsubscribed || c.suppressed) continue;

    let match = false;
    switch (segmentKey) {
      case 'all_eligible':
        match = true;
        break;
      case 'workshop_registrants':
        match = c.source_type === 'workshop_registration' || c.workshop_status !== 'none';
        break;
      case 'workshop_attendees':
        match = c.workshop_status === 'attended' || c.source_type === 'workshop_attendee';
        break;
      case 'workshop_non_attendees':
        match = c.workshop_status === 'registered' || c.workshop_status === 'no_show';
        break;
      case 'paid_students':
        match = c.source_type === 'paid_student' || c.enrollment_status === 'enrolled';
        break;
      case 'prospective_students':
        match = c.enrollment_status !== 'enrolled' && c.source_type !== 'paid_student';
        break;
      case 'newsletter_subscribers':
        match = c.source_type === 'newsletter_subscriber';
        break;
      case 'custom':
        match = customSet.has(c.id);
        break;
      default:
        match = false;
    }
    if (match) {
      seen.add(email);
      eligible.push(c);
    }
  }
  return eligible;
}

async function logAudit(
  db: any,
  actorId: string,
  action: string,
  entityType: string,
  entityId: string | null,
  detail: Record<string, unknown> = {},
) {
  await db.from('marketing_audit_logs').insert({
    actor_id: actorId,
    action,
    entity_type: entityType,
    entity_id: entityId,
    detail,
  });
}

async function getManyReachSnapshot() {
  const configured = Boolean(Deno.env.get('MANYREACH_API_KEY')?.trim());
  if (!configured) {
    return {
      connected: false,
      configured: false,
      account: null,
      senders: [],
      campaigns: [],
      lists: [],
      error: 'MANYREACH_API_KEY is not set in Supabase Edge Function secrets.',
    };
  }
  try {
    const [account, sendersRes, campaignsRes, listsRes] = await Promise.all([
      manyreach.getAccount(),
      manyreach.listSenders(100),
      manyreach.listCampaigns(100, false),
      manyreach.listLists(100),
    ]);
    return {
      connected: true,
      configured: true,
      account,
      senders: sendersRes?.items || [],
      campaigns: campaignsRes?.items || [],
      lists: listsRes?.items || [],
      error: null,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to connect to ManyReach API';
    return {
      connected: false,
      configured: true,
      account: null,
      senders: [],
      campaigns: [],
      lists: listsResFallback(),
      error: msg,
    };
  }
}

function listsResFallback() {
  return [];
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);

  try {
    const user = await userFor(req);
    const db = service();
    const { data: adminRow } = await db
      .from('admins')
      .select('user_id')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!adminRow) {
      return reply({ error: 'Administrator access required.' }, 403);
    }

    const body = await req.json().catch(() => ({}));
    const action = cleanStr(body.action, 60);

    if (action === 'status' || action === 'test_connection') {
      const [mr, settingsRes, contactsRes, campaignsRes, templatesRes, automationsRes, auditRes] =
        await Promise.all([
          getManyReachSnapshot(),
          db.from('marketing_settings').select('*').eq('id', 1).maybeSingle(),
          db
            .from('marketing_contacts')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(2000),
          db
            .from('marketing_campaigns')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(200),
          db
            .from('marketing_templates')
            .select('*')
            .order('is_system', { ascending: false })
            .order('name'),
          db.from('marketing_automations').select('*').order('category').order('title'),
          db
            .from('marketing_audit_logs')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(40),
        ]);

      await db.from('marketing_settings').upsert(
        {
          id: 1,
          last_error: mr.error,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
      );

      return reply({
        manyreach: mr,
        settings: settingsRes.data || { id: 1 },
        contacts: contactsRes.data || [],
        localCampaigns: campaignsRes.data || [],
        templates: templatesRes.data || [],
        automations: automationsRes.data || [],
        auditLogs: auditRes.data || [],
      });
    }

    if (action === 'save_settings') {
      const senderId = body.default_sender_id ? Number(body.default_sender_id) : null;
      const senderEmail = cleanStr(body.default_sender_email, 256) || null;
      const senderName = cleanStr(body.default_sender_name, 160) || null;
      const { data, error } = await db
        .from('marketing_settings')
        .upsert(
          {
            id: 1,
            default_sender_id: senderId,
            default_sender_email: senderEmail,
            default_sender_name: senderName,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' },
        )
        .select('*')
        .single();
      if (error) throw error;
      await logAudit(db, user.id, 'settings.updated', 'settings', '1', { senderId, senderEmail });
      return reply({ settings: data });
    }

    if (action === 'sync_sources') {
      // Pull existing contacts from crm_leads, paid orders, and enrollments + profiles without duplicating
      const [leadsRes, ordersRes, enrollRes, profilesRes, coursesRes, existingRes] =
        await Promise.all([
          db
            .from('crm_leads')
            .select('id, name, email, source, stage, email_opt_in, created_at, course_id'),
          db
            .from('orders')
            .select('id, buyer_email, buyer_name, course_id, status, created_at')
            .eq('status', 'paid'),
          db.from('enrollments').select('user_id, course_id, created_at'),
          db.from('profiles').select('id, name'),
          db.from('courses').select('id, title'),
          db
            .from('marketing_contacts')
            .select(
              'email, marketing_consent, unsubscribed, suppressed, workshop_status, source_type',
            ),
        ]);

      const courseMap = new Map((coursesRes.data || []).map((c: any) => [c.id, c.title]));
      const profileMap = new Map((profilesRes.data || []).map((p: any) => [p.id, p.name]));
      const existingMap = new Map(
        (existingRes.data || []).map((c: any) => [String(c.email).toLowerCase(), c]),
      );
      const byEmail = new Map<string, any>();

      // 1. Existing registered users / enrollments
      for (const en of enrollRes.data || []) {
        // Orders contain emails for paid students; enrollments link to user_id
        const name = profileMap.get(en.user_id) || '';
        const matchingOrder = (ordersRes.data || []).find(
          (o: any) => o.course_id === en.course_id && o.buyer_email,
        );
        if (matchingOrder && isValidEmail(String(matchingOrder.buyer_email).toLowerCase())) {
          const email = String(matchingOrder.buyer_email).toLowerCase();
          const { firstName, lastName } = splitName(matchingOrder.buyer_name || name);
          const existing = existingMap.get(email);
          byEmail.set(email, {
            email,
            first_name: firstName || null,
            last_name: lastName || null,
            source_type: 'paid_student',
            source_ref_id: en.course_id,
            course_name: courseMap.get(en.course_id) || '3D Printing Millionaire',
            enrollment_status: 'enrolled',
            workshop_status: existing?.workshop_status || 'none',
            marketing_consent: existing ? existing.marketing_consent : false, // Never auto-subscribe without explicit permission
            registration_date: en.created_at,
          });
        }
      }

      // 2. Paid orders directly
      for (const o of ordersRes.data || []) {
        const email = cleanStr(o.buyer_email, 256).toLowerCase();
        if (!isValidEmail(email)) continue;
        const existing = existingMap.get(email);
        const { firstName, lastName } = splitName(o.buyer_name);
        byEmail.set(email, {
          email,
          first_name: firstName || byEmail.get(email)?.first_name || null,
          last_name: lastName || byEmail.get(email)?.last_name || null,
          source_type: 'paid_student',
          source_ref_id: o.id,
          course_name: courseMap.get(o.course_id) || '3D Printing Millionaire',
          enrollment_status: 'enrolled',
          workshop_status: existing?.workshop_status || 'none',
          marketing_consent: existing ? existing.marketing_consent : false,
          registration_date: o.created_at,
        });
      }

      // 3. CRM Leads & Workshop Registrations
      for (const lead of leadsRes.data || []) {
        const email = cleanStr(lead.email, 256).toLowerCase();
        if (!isValidEmail(email)) continue;
        const existing = existingMap.get(email);
        const prev = byEmail.get(email);
        const isWorkshop = /workshop|deftform/i.test(lead.source || '');
        const { firstName, lastName } = splitName(lead.name);
        const consent = Boolean(lead.email_opt_in) || Boolean(existing?.marketing_consent);
        byEmail.set(email, {
          email,
          first_name: prev?.first_name || firstName || null,
          last_name: prev?.last_name || lastName || null,
          source_type:
            prev?.source_type === 'paid_student'
              ? 'paid_student'
              : isWorkshop
                ? 'workshop_registration'
                : 'registered_customer',
          source_ref_id: prev?.source_ref_id || lead.id,
          course_name:
            prev?.course_name ||
            (lead.course_id ? courseMap.get(lead.course_id) : '3D Printing Millionaire'),
          enrollment_status:
            prev?.enrollment_status ||
            (lead.stage === 'converted' ? 'enrolled' : lead.stage || 'prospect'),
          workshop_status: isWorkshop
            ? existing?.workshop_status && existing.workshop_status !== 'none'
              ? existing.workshop_status
              : 'registered'
            : existing?.workshop_status || 'none',
          marketing_consent: consent,
          registration_date: prev?.registration_date || lead.created_at,
        });
      }

      const records = Array.from(byEmail.values());
      if (records.length > 0) {
        const { error: upsertErr } = await db
          .from('marketing_contacts')
          .upsert(records, { onConflict: 'email', ignoreDuplicates: false });
        if (upsertErr) throw upsertErr;
      }

      await db.from('marketing_settings').upsert(
        {
          id: 1,
          last_sync_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
      );

      await logAudit(db, user.id, 'contacts.synced_sources', 'contacts', null, {
        synced: records.length,
      });
      const { data: allContacts } = await db
        .from('marketing_contacts')
        .select('*')
        .order('created_at', { ascending: false });
      return reply({ imported: records.length, contacts: allContacts || [] });
    }

    if (action === 'add_contact' || action === 'import_contacts') {
      const incoming =
        action === 'add_contact'
          ? [body.contact]
          : Array.isArray(body.contacts)
            ? body.contacts
            : [];
      const validRows: any[] = [];
      const seen = new Set<string>();

      for (const item of incoming) {
        const email = cleanStr(item?.email, 256).toLowerCase();
        if (!isValidEmail(email) || seen.has(email)) continue;
        seen.add(email);
        validRows.push({
          email,
          first_name: cleanStr(item?.first_name, 100) || null,
          last_name: cleanStr(item?.last_name, 100) || null,
          source_type: item?.source_type || 'manual_import',
          course_name: cleanStr(item?.course_name, 160) || '3D Printing Millionaire',
          enrollment_status: cleanStr(item?.enrollment_status, 60) || 'prospect',
          workshop_status: item?.workshop_status || 'none',
          marketing_consent: Boolean(item?.marketing_consent),
          registration_date: item?.registration_date || new Date().toISOString(),
          sync_status: 'pending',
        });
      }

      if (!validRows.length) return reply({ error: 'No valid email addresses provided.' }, 400);
      const { error } = await db
        .from('marketing_contacts')
        .upsert(validRows, { onConflict: 'email' });
      if (error) throw error;
      await logAudit(db, user.id, 'contacts.imported', 'contacts', null, {
        count: validRows.length,
      });
      const { data: allContacts } = await db
        .from('marketing_contacts')
        .select('*')
        .order('created_at', { ascending: false });
      return reply({ imported: validRows.length, contacts: allContacts || [] });
    }

    if (action === 'bulk_update_contacts') {
      const ids: string[] = Array.isArray(body.ids)
        ? body.ids.filter((x: unknown): x is string => typeof x === 'string' && x.length > 0)
        : [];
      if (!ids.length) return reply({ error: 'Select at least one contact.' }, 400);
      if (typeof body.marketing_consent !== 'boolean') {
        return reply({ error: 'Specify marketing_consent boolean.' }, 400);
      }

      let q = db
        .from('marketing_contacts')
        .update({
          marketing_consent: body.marketing_consent,
          updated_at: new Date().toISOString(),
        })
        .in('id', ids);

      // Never auto-grant consent to unsubscribed or suppressed contacts
      if (body.marketing_consent === true) {
        q = q.eq('unsubscribed', false).eq('suppressed', false);
      }

      const { data: updatedRows, error } = await q.select('*');
      if (error) throw error;

      await logAudit(db, user.id, 'contacts.bulk_consent', 'contacts', null, {
        requested: ids.length,
        updated: updatedRows?.length || 0,
        marketing_consent: body.marketing_consent,
      });

      const { data: allContacts } = await db
        .from('marketing_contacts')
        .select('*')
        .order('created_at', { ascending: false });

      return reply({ updated: updatedRows?.length || 0, contacts: allContacts || [] });
    }

    if (action === 'update_contact') {
      const contactId = cleanStr(body.id, 60);
      if (!contactId) return reply({ error: 'Contact ID required.' }, 400);
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      for (const field of ['marketing_consent', 'unsubscribed', 'suppressed']) {
        if (typeof body[field] === 'boolean') patch[field] = body[field];
      }
      if (typeof body.workshop_status === 'string') patch.workshop_status = body.workshop_status;
      if (typeof body.suppression_reason === 'string')
        patch.suppression_reason = cleanStr(body.suppression_reason, 200);

      const { data: updated, error } = await db
        .from('marketing_contacts')
        .update(patch)
        .eq('id', contactId)
        .select('*')
        .single();
      if (error) throw error;

      // Sync unsubscribe/suppression to ManyReach blacklist if API key configured
      if (
        (patch.unsubscribed === true || patch.suppressed === true) &&
        Deno.env.get('MANYREACH_API_KEY')?.trim()
      ) {
        try {
          await manyreach.blacklistEmails([updated.email]);
        } catch {
          // Non-fatal; local suppression is authoritative
        }
      }

      await logAudit(db, user.id, 'contact.updated', 'contact', contactId, patch);
      return reply({ contact: updated });
    }

    if (action === 'sync_to_manyreach') {
      const contactIds: string[] = Array.isArray(body.contact_ids) ? body.contact_ids : [];
      let query = db
        .from('marketing_contacts')
        .select('*')
        .eq('marketing_consent', true)
        .eq('unsubscribed', false)
        .eq('suppressed', false);

      if (contactIds.length > 0) {
        query = query.in('id', contactIds);
      }

      const { data: eligible, error } = await query;
      if (error) throw error;
      if (!eligible?.length) {
        return reply({ synced: 0, message: 'No eligible consented contacts to synchronize.' });
      }

      let syncedCount = 0;
      const errors: string[] = [];
      const listId = body.list_id ? Number(body.list_id) : undefined;

      for (let i = 0; i < eligible.length; i += 50) {
        const batch = eligible.slice(i, i + 50);
        try {
          if (batch.length === 1) {
            await manyreach.addProspect({
              ...toProspectPayload(batch[0]),
              ...(listId ? { baseListId: listId } : {}),
            });
          } else {
            await manyreach.bulkAddProspects(
              batch.map(toProspectPayload),
              listId ? { listId } : undefined,
            );
          }
          const ids = batch.map((c: any) => c.id);
          await db
            .from('marketing_contacts')
            .update({
              sync_status: 'synced',
              last_synced_at: new Date().toISOString(),
              last_sync_error: null,
              updated_at: new Date().toISOString(),
            })
            .in('id', ids);
          syncedCount += batch.length;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'ManyReach sync failed';
          errors.push(msg);
          for (const c of batch) {
            await db
              .from('marketing_contacts')
              .update({
                sync_status: 'failed',
                sync_attempts: (c.sync_attempts || 0) + 1,
                last_sync_error: msg.slice(0, 300),
                updated_at: new Date().toISOString(),
              })
              .eq('id', c.id);
          }
        }
      }

      await db.from('marketing_settings').upsert(
        {
          id: 1,
          last_sync_at: new Date().toISOString(),
          last_error: errors[0] || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
      );

      await logAudit(db, user.id, 'contacts.synced_manyreach', 'contacts', null, {
        syncedCount,
        errors,
      });
      const { data: refreshed } = await db
        .from('marketing_contacts')
        .select('*')
        .order('created_at', { ascending: false });
      return reply({ synced: syncedCount, errors, contacts: refreshed || [] });
    }

    if (action === 'send_test_email') {
      const senderId = Number(body.sender_id);
      const toEmail = cleanStr(body.to_email, 256).toLowerCase();
      const subject = cleanStr(body.subject, 500);
      const htmlBody = cleanStr(body.body, 100000);
      if (!senderId || !isValidEmail(toEmail) || !subject || !htmlBody) {
        return reply(
          { error: 'Sender, valid recipient email, subject, and body are required.' },
          400,
        );
      }
      const res = await manyreach.sendTestEmail(senderId, {
        to: [toEmail],
        subject,
        body: htmlBody,
      });
      await logAudit(db, user.id, 'campaign.test_email_sent', 'sender', String(senderId), {
        toEmail,
        subject,
      });
      return reply({ result: res });
    }

    if (action === 'create_campaign' || action === 'launch_campaign') {
      const name = cleanStr(body.name, 200);
      const subject = cleanStr(body.subject, 500);
      const htmlBody = cleanStr(body.body, 100000);
      const senderEmail = cleanStr(body.sender_email, 256);
      const senderName = cleanStr(body.sender_name, 160);
      const senderId = body.sender_id ? Number(body.sender_id) : null;
      const segmentKey = cleanStr(body.segment_key, 60) || 'all_eligible';
      const customIds: string[] = Array.isArray(body.custom_contact_ids)
        ? body.custom_contact_ids
        : [];
      const deliveryMode = cleanStr(body.delivery_mode, 20) || 'draft'; // 'draft' | 'now' | 'schedule'

      if (!name || !subject || !htmlBody || !senderEmail) {
        return reply({ error: 'Campaign name, sender, subject, and HTML body are required.' }, 400);
      }

      const { data: allContacts } = await db.from('marketing_contacts').select('*');
      const eligible = filterSegment(allContacts || [], segmentKey, customIds);

      if (deliveryMode !== 'draft' && eligible.length === 0) {
        return reply({ error: 'No eligible marketing recipients in the selected segment.' }, 400);
      }

      const campaignPayload: Record<string, unknown> = {
        name,
        fromEmails: senderEmail,
        fromName: senderName || '3D Printing Millionaire',
        replyToEmail: senderEmail,
        subject,
        body: htmlBody,
        textOnlyEmails: false,
        sendUnsubscribeListHeader: true,
        trackOpens: true,
        trackClicks: true,
      };

      if (deliveryMode === 'schedule' && body.scheduled_at) {
        const dt = new Date(body.scheduled_at);
        if (Number.isNaN(dt.getTime())) {
          return reply({ error: 'Invalid schedule date/time.' }, 400);
        }
        campaignPayload.scheduleSending = true;
        campaignPayload.scheduleTimeZone = cleanStr(body.schedule_timezone, 80) || 'Asia/Kolkata';
        campaignPayload.scheduleSendOnDateEnabled = true;
        campaignPayload.scheduleSendOnDate = dt.toISOString().slice(0, 10);
        campaignPayload.scheduleSendOnDateHours = dt.getUTCHours();
        campaignPayload.scheduleSendOnDateMinutes = dt.getUTCMinutes();
      }

      const created = await manyreach.createCampaign(campaignPayload);
      const campaignId = Number(created?.campaignId || created?.id);
      if (!campaignId) {
        return reply({ error: 'ManyReach did not return a campaign ID.' }, 502);
      }

      // Enroll eligible contacts in batches of 50
      if (eligible.length > 0) {
        for (let i = 0; i < eligible.length; i += 50) {
          const batch = eligible.slice(i, i + 50);
          await manyreach.bulkAddProspects(batch.map(toProspectPayload), { campaignId });
        }
      }

      let finalStatus = created?.status || 'Draft';
      if (deliveryMode === 'now' || deliveryMode === 'schedule') {
        if (!body.confirmed) {
          return reply(
            { error: 'Explicit administrator confirmation is required to start the campaign.' },
            400,
          );
        }
        await manyreach.startCampaign(campaignId);
        finalStatus = deliveryMode === 'schedule' ? 'Scheduled' : 'Running';
      }

      const { data: savedCampaign, error: saveErr } = await db
        .from('marketing_campaigns')
        .upsert(
          {
            manyreach_campaign_id: campaignId,
            name,
            subject,
            html_body: htmlBody,
            sender_id: senderId,
            sender_email: senderEmail,
            sender_name: senderName,
            segment_key: segmentKey,
            recipient_count: eligible.length,
            status: finalStatus,
            scheduled_at: body.scheduled_at || null,
            schedule_timezone: cleanStr(body.schedule_timezone, 80) || 'Asia/Kolkata',
            created_by: user.id,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'manyreach_campaign_id' },
        )
        .select('*')
        .single();

      if (saveErr) throw saveErr;
      await logAudit(db, user.id, `campaign.${deliveryMode}`, 'campaign', String(campaignId), {
        name,
        recipientCount: eligible.length,
        status: finalStatus,
      });

      return reply({
        campaign: savedCampaign,
        manyreachCampaign: created,
        recipientCount: eligible.length,
      });
    }

    if (action === 'start_campaign' || action === 'pause_campaign') {
      const campaignId = Number(body.manyreach_campaign_id);
      if (!campaignId) return reply({ error: 'ManyReach campaign ID required.' }, 400);
      if (action === 'start_campaign') {
        await manyreach.startCampaign(campaignId);
      } else {
        await manyreach.pauseCampaign(campaignId);
      }
      const nextStatus = action === 'start_campaign' ? 'Running' : 'Paused';
      await db
        .from('marketing_campaigns')
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq('manyreach_campaign_id', campaignId);
      await logAudit(db, user.id, action, 'campaign', String(campaignId), { status: nextStatus });
      return reply({ status: nextStatus });
    }

    if (action === 'campaign_stats') {
      const campaignId = Number(body.manyreach_campaign_id);
      if (!campaignId) return reply({ error: 'ManyReach campaign ID required.' }, 400);
      const [campaign, stats, prospects] = await Promise.all([
        manyreach.getCampaign(campaignId),
        manyreach.getCampaignStats(campaignId, {
          dateStart: cleanStr(body.date_start, 30) || undefined,
          dateEnd: cleanStr(body.date_end, 30) || undefined,
          refresh: Boolean(body.refresh),
        }),
        manyreach.getCampaignProspects(campaignId, 100, 1),
      ]);
      return reply({
        campaign,
        stats,
        prospects: prospects?.items || [],
      });
    }

    if (action === 'save_template') {
      const id = cleanStr(body.id, 60) || undefined;
      const name = cleanStr(body.name, 160);
      const category = cleanStr(body.category, 80) || 'Custom';
      const subject = cleanStr(body.subject, 500);
      const htmlBody = cleanStr(body.html_body, 100000);
      if (!name || !subject || !htmlBody) {
        return reply({ error: 'Template name, subject, and HTML body are required.' }, 400);
      }
      const slug =
        cleanStr(body.slug, 100) ||
        name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
      const { data, error } = await db
        .from('marketing_templates')
        .upsert(
          {
            ...(id ? { id } : {}),
            slug,
            name,
            category,
            subject,
            html_body: htmlBody,
            updated_at: new Date().toISOString(),
          },
          { onConflict: id ? 'id' : 'slug' },
        )
        .select('*')
        .single();
      if (error) throw error;
      await logAudit(db, user.id, 'template.saved', 'template', data.id, { name });
      return reply({ template: data });
    }

    if (action === 'save_automation') {
      const key = cleanStr(body.key, 80);
      if (!key) return reply({ error: 'Automation key required.' }, 400);
      const { data, error } = await db
        .from('marketing_automations')
        .update({
          enabled: Boolean(body.enabled),
          manyreach_campaign_id: body.manyreach_campaign_id
            ? Number(body.manyreach_campaign_id)
            : null,
          manyreach_campaign_name: cleanStr(body.manyreach_campaign_name, 200) || null,
          sender_id: body.sender_id ? Number(body.sender_id) : null,
          updated_at: new Date().toISOString(),
        })
        .eq('key', key)
        .select('*')
        .single();
      if (error) throw error;
      await logAudit(db, user.id, 'automation.updated', 'automation', key, {
        enabled: data.enabled,
        campaignId: data.manyreach_campaign_id,
      });
      return reply({ automation: data });
    }

    if (action === 'run_automation') {
      const key = cleanStr(body.key, 80);
      const { data: auto, error: autoErr } = await db
        .from('marketing_automations')
        .select('*')
        .eq('key', key)
        .single();
      if (autoErr || !auto) return reply({ error: 'Automation not found.' }, 404);
      if (!auto.enabled) return reply({ error: 'Enable this automation before running it.' }, 400);
      if (!auto.manyreach_campaign_id)
        return reply({ error: 'Map a ManyReach campaign to this automation first.' }, 400);

      const segmentByKey: Record<string, string> = {
        workshop_intro: 'workshop_registrants',
        workshop_followup: 'workshop_non_attendees',
        course_updates: 'paid_students',
        lead_nurturing: 'prospective_students',
        re_engagement: 'prospective_students',
      };
      const segmentKey = segmentByKey[key] || 'all_eligible';

      const [contactsRes, enrolledRes] = await Promise.all([
        db.from('marketing_contacts').select('*'),
        db.from('marketing_automation_enrollments').select('email').eq('automation_key', key),
      ]);
      const alreadyEnrolled = new Set(
        (enrolledRes.data || []).map((r: any) => String(r.email).toLowerCase()),
      );
      const eligible = filterSegment(contactsRes.data || [], segmentKey).filter(
        (c) => !alreadyEnrolled.has(String(c.email).toLowerCase()),
      );

      if (eligible.length === 0) {
        return reply({
          enrolled: 0,
          message: 'No new eligible contacts to enroll (duplicates prevented).',
        });
      }

      let newlyInserted = 0;
      for (let i = 0; i < eligible.length; i += 50) {
        const batch = eligible.slice(i, i + 50);
        await manyreach.bulkAddProspects(batch.map(toProspectPayload), {
          campaignId: auto.manyreach_campaign_id,
          addOnlyIfNew: true,
        });
        for (const c of batch) {
          const { error: insErr } = await db.from('marketing_automation_enrollments').insert({
            automation_key: key,
            email: String(c.email).toLowerCase(),
            manyreach_campaign_id: auto.manyreach_campaign_id,
          });
          if (!insErr) newlyInserted++;
          else if (insErr.code !== '23505') throw insErr;
        }
      }

      const { count: totalEnrolled } = await db
        .from('marketing_automation_enrollments')
        .select('id', { count: 'exact', head: true })
        .eq('automation_key', key);

      const { data: updatedAuto } = await db
        .from('marketing_automations')
        .update({
          last_run_at: new Date().toISOString(),
          enrolled_count: totalEnrolled ?? (auto.enrolled_count || 0) + newlyInserted,
          updated_at: new Date().toISOString(),
        })
        .eq('key', key)
        .select('*')
        .single();

      await logAudit(db, user.id, 'automation.executed', 'automation', key, {
        enrolled: eligible.length,
        campaignId: auto.manyreach_campaign_id,
      });
      return reply({ enrolled: eligible.length, automation: updatedAuto });
    }

    return reply({ error: 'Unsupported action.' }, 400);
  } catch (err) {
    if (err instanceof ManyReachError) {
      return reply({ error: err.message, retryAfterMs: err.retryAfterMs }, err.status);
    }
    const msg = err instanceof Error ? err.message : 'Unexpected server error';
    const status = /sign in|invalid session/i.test(msg) ? 401 : 500;
    return reply({ error: msg }, status);
  }
});
