import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  FileText,
  Filter,
  Mail,
  Monitor,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Send,
  Settings,
  Smartphone,
  Upload,
  Users,
  Workflow,
} from 'lucide-react';
import { db } from '../../../lib';
import { SYSTEM_EMAIL_TEMPLATES, type EmailTemplateSeed } from './emailTemplates';
import './emailMarketing.css';

type TabKey =
  | 'Overview'
  | 'Campaigns'
  | 'Contacts'
  | 'Audience Segments'
  | 'Email Templates'
  | 'Automations'
  | 'Analytics'
  | 'ManyReach Settings';

export type SegmentKey =
  | 'all_eligible'
  | 'workshop_registrants'
  | 'workshop_attendees'
  | 'workshop_non_attendees'
  | 'paid_students'
  | 'prospective_students'
  | 'newsletter_subscribers'
  | 'custom';

interface ContactRow {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  source_type: string;
  course_name: string | null;
  enrollment_status: string | null;
  workshop_status: string;
  marketing_consent: boolean;
  unsubscribed: boolean;
  suppressed: boolean;
  registration_date: string | null;
  sync_status: string;
  sync_attempts: number;
  last_synced_at: string | null;
  last_sync_error: string | null;
}

const SEGMENT_DEFS: { key: SegmentKey; label: string; description: string }[] = [
  {
    key: 'all_eligible',
    label: 'All Eligible Marketing Contacts',
    description: 'All consented, active, non-suppressed contacts.',
  },
  {
    key: 'workshop_registrants',
    label: 'Workshop Registrants',
    description: 'Contacts who registered for the 3D printing workshop.',
  },
  {
    key: 'workshop_attendees',
    label: 'Workshop Attendees',
    description: 'Workshop registrants marked as attended.',
  },
  {
    key: 'workshop_non_attendees',
    label: 'Workshop Non-Attendees',
    description: 'Registered contacts who have not attended.',
  },
  {
    key: 'paid_students',
    label: 'Paid Course Students',
    description: 'Verified paid and enrolled course students with consent.',
  },
  {
    key: 'prospective_students',
    label: 'Prospective Students',
    description: 'Consented leads not yet enrolled in the paid course.',
  },
  {
    key: 'newsletter_subscribers',
    label: 'Newsletter Subscribers',
    description: 'Contacts subscribed specifically to newsletters.',
  },
  {
    key: 'custom',
    label: 'Custom Selected Contacts',
    description: 'Hand-picked eligible contacts from your directory.',
  },
];

const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

export function filterEligibleSegment(
  contacts: ContactRow[],
  segmentKey: SegmentKey,
  customIds: string[] = [],
): ContactRow[] {
  const seen = new Set<string>();
  const customSet = new Set(customIds);
  const out: ContactRow[] = [];
  for (const c of contacts) {
    const email = String(c.email || '')
      .trim()
      .toLowerCase();
    if (!EMAIL_RE.test(email) || seen.has(email)) continue;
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
    }
    if (match) {
      seen.add(email);
      out.push(c);
    }
  }
  return out;
}

function renderPersonalizedHtml(html: string, sample?: ContactRow | null): string {
  const first = sample?.first_name || 'Rahul';
  const last = sample?.last_name || 'Maker';
  const course = sample?.course_name || '3D Printing Millionaire';
  return html
    .replace(/\{\{FIRSTNAME\}\}/g, first)
    .replace(/\{\{LASTNAME\}\}/g, last)
    .replace(/\{\{CUSTOM1\}\}/g, course)
    .replace(/\{\{UNSUBSCRIBE_LINK\}\}/g, '#unsubscribe-preview');
}

function sumSeries(series?: { count?: (number | null)[] } | null): number {
  if (!series?.count || !Array.isArray(series.count)) return 0;
  return series.count.reduce<number>((acc, v) => acc + (typeof v === 'number' ? v : 0), 0);
}

export function EmailMarketingPanel({
  notify,
  adminEmail,
}: {
  notify: (msg: string) => void;
  adminEmail?: string;
}) {
  const [tab, setTab] = useState<TabKey>('Overview');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string>('');
  const [manyreach, setManyreach] = useState<any>({
    connected: false,
    configured: false,
    senders: [],
    campaigns: [],
    lists: [],
    error: null,
  });
  const [settings, setSettings] = useState<any>({ id: 1 });
  const [contacts, setContacts] = useState<ContactRow[]>([]);
  const [localCampaigns, setLocalCampaigns] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>(SYSTEM_EMAIL_TEMPLATES);
  const [automations, setAutomations] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // Contacts UI state
  const [contactSearch, setContactSearch] = useState('');
  const [contactFilter, setContactFilter] = useState('all');
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);
  const [newContact, setNewContact] = useState({
    email: '',
    first_name: '',
    last_name: '',
    source_type: 'newsletter_subscriber',
    marketing_consent: true,
  });
  const [bulkImportText, setBulkImportText] = useState('');
  const [showImport, setShowImport] = useState(false);

  // Campaign Wizard state
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [draft, setDraft] = useState({
    name: '',
    sender_id: '',
    sender_email: '',
    sender_name: '3D Printing Millionaire',
    subject: SYSTEM_EMAIL_TEMPLATES[0].subject,
    body: SYSTEM_EMAIL_TEMPLATES[0].html_body,
    segment_key: 'all_eligible' as SegmentKey,
    delivery_mode: 'draft' as 'draft' | 'now' | 'schedule',
    scheduled_at: '',
    schedule_timezone: 'Asia/Kolkata',
    confirmed: false,
  });
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [testEmailAddress, setTestEmailAddress] = useState(adminEmail || '');

  // Template editor state
  const [activeTemplate, setActiveTemplate] = useState<EmailTemplateSeed & { id?: string }>(
    SYSTEM_EMAIL_TEMPLATES[0],
  );
  const [templatePreviewMode, setTemplatePreviewMode] = useState<'desktop' | 'mobile'>('desktop');

  // Analytics state
  const [selectedAnalyticsCampaignId, setSelectedAnalyticsCampaignId] = useState<string>('');
  const [analyticsDateStart, setAnalyticsDateStart] = useState('');
  const [analyticsDateEnd, setAnalyticsDateEnd] = useState('');
  const [analyticsData, setAnalyticsData] = useState<any>(null);

  const invoke = useCallback(async (action: string, payload: Record<string, unknown> = {}) => {
    if (!db) throw new Error('Supabase must be configured to invoke ManyReach Edge Functions.');
    const { data, error } = await db.functions.invoke('manyreach-marketing', {
      body: { action, ...payload },
    });
    if (error) throw new Error(error.message || 'Marketing API request failed.');
    if (data?.error) throw new Error(data.error);
    return data;
  }, []);

  const loadAll = useCallback(
    async (action: 'status' | 'test_connection' = 'status') => {
      setLoading(true);
      try {
        const data = await invoke(action);
        setManyreach(data.manyreach || { connected: false, senders: [], campaigns: [], lists: [] });
        setSettings(data.settings || { id: 1 });
        setContacts(data.contacts || []);
        setLocalCampaigns(data.localCampaigns || []);
        setTemplates(data.templates?.length ? data.templates : SYSTEM_EMAIL_TEMPLATES);
        setAutomations(data.automations || []);
        setAuditLogs(data.auditLogs || []);

        const senders = data.manyreach?.senders || [];
        if (senders.length && !draft.sender_email) {
          const def =
            senders.find((s: any) => s.senderId === data.settings?.default_sender_id) || senders[0];
          setDraft((prev) => ({
            ...prev,
            sender_id: String(def.senderId || ''),
            sender_email: def.email || '',
            sender_name: def.fromName || '3D Printing Millionaire',
          }));
        }
        const mrCampaigns = data.manyreach?.campaigns || [];
        if (mrCampaigns.length && !selectedAnalyticsCampaignId) {
          setSelectedAnalyticsCampaignId(String(mrCampaigns[0].campaignId));
        }
      } catch (e: any) {
        notify(e.message || 'Failed to load email marketing data.');
      } finally {
        setLoading(false);
      }
    },
    [invoke, notify, draft.sender_email, selectedAnalyticsCampaignId],
  );

  useEffect(() => {
    loadAll('status');
  }, []);

  const eligibleContacts = useMemo(
    () => filterEligibleSegment(contacts, draft.segment_key, selectedContactIds),
    [contacts, draft.segment_key, selectedContactIds],
  );

  const filteredContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    return contacts.filter((c) => {
      if (contactFilter === 'eligible' && (!c.marketing_consent || c.unsubscribed || c.suppressed))
        return false;
      if (contactFilter === 'unsubscribed' && !c.unsubscribed && !c.suppressed) return false;
      if (contactFilter === 'failed' && c.sync_status !== 'failed') return false;
      if (contactFilter === 'synced' && c.sync_status !== 'synced') return false;
      if (!q) return true;
      return (
        c.email.toLowerCase().includes(q) ||
        (c.first_name || '').toLowerCase().includes(q) ||
        (c.last_name || '').toLowerCase().includes(q) ||
        (c.source_type || '').toLowerCase().includes(q)
      );
    });
  }, [contacts, contactSearch, contactFilter]);

  const segmentCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const seg of SEGMENT_DEFS) {
      map[seg.key] = filterEligibleSegment(contacts, seg.key, selectedContactIds).length;
    }
    return map;
  }, [contacts, selectedContactIds]);

  const allCampaigns = useMemo(() => {
    const mrList = (manyreach.campaigns || []).map((c: any) => ({
      manyreach_campaign_id: c.campaignId,
      name: c.name,
      subject: c.subject,
      sender_email: c.fromEmails,
      status: c.status,
      prospectCount: c.prospectCount ?? 0,
      sentCount: c.sentCount ?? 0,
      openCount: c.openCount ?? 0,
      clickCount: c.clickCount ?? 0,
      replyCount: c.replyCount ?? 0,
      bounceCount: (c.bounceCount ?? 0) + (c.softBounceCount ?? 0),
      createdAt: c.createdAt,
    }));
    const mrIds = new Set(mrList.map((c: any) => c.manyreach_campaign_id));
    const localOnly = localCampaigns
      .filter((lc) => !mrIds.has(lc.manyreach_campaign_id))
      .map((lc) => ({
        manyreach_campaign_id: lc.manyreach_campaign_id,
        name: lc.name,
        subject: lc.subject,
        sender_email: lc.sender_email,
        status: lc.status,
        prospectCount: lc.recipient_count,
        sentCount: 0,
        openCount: 0,
        clickCount: 0,
        replyCount: 0,
        bounceCount: 0,
        createdAt: lc.created_at,
      }));
    return [...mrList, ...localOnly];
  }, [manyreach.campaigns, localCampaigns]);

  async function runAction(label: string, fn: () => Promise<void>) {
    setBusy(label);
    try {
      await fn();
    } catch (e: any) {
      notify(e.message || 'Action failed.');
    } finally {
      setBusy('');
    }
  }

  function insertVar(token: string) {
    setDraft((prev) => ({ ...prev, body: `${prev.body}\n${token}` }));
  }

  async function handleFetchAnalytics(refresh = false) {
    if (!selectedAnalyticsCampaignId) return;
    await runAction('analytics', async () => {
      const res = await invoke('campaign_stats', {
        manyreach_campaign_id: Number(selectedAnalyticsCampaignId),
        date_start: analyticsDateStart || undefined,
        date_end: analyticsDateEnd || undefined,
        refresh,
      });
      setAnalyticsData(res);
    });
  }

  function exportAnalyticsCsv() {
    if (!analyticsData?.campaign) return;
    const c = analyticsData.campaign;
    const rows = [
      [
        'Campaign ID',
        'Name',
        'Status',
        'Enrolled',
        'Sent',
        'Opened',
        'Clicked',
        'Replies',
        'Bounced',
        'Unsubscribed',
      ],
      [
        c.campaignId,
        c.name,
        c.status,
        c.prospectCount ?? 0,
        c.sentCount ?? 0,
        c.openCount ?? 0,
        c.clickCount ?? 0,
        c.replyCount ?? 0,
        (c.bounceCount ?? 0) + (c.softBounceCount ?? 0),
        sumSeries(analyticsData.stats?.unspamSeries),
      ],
    ];
    const csv = rows
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `manyreach-campaign-${c.campaignId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const tabs: [TabKey, React.ComponentType<{ size?: number }>][] = [
    ['Overview', Activity],
    ['Campaigns', Send],
    ['Contacts', Users],
    ['Audience Segments', Filter],
    ['Email Templates', FileText],
    ['Automations', Workflow],
    ['Analytics', BarChart3],
    ['ManyReach Settings', Settings],
  ];

  return (
    <div className="em-root">
      <div className="apphead">
        <div className="apphead-title">
          <div className="kicker">MANYREACH V2 INTEGRATION</div>
          <h1>Email Marketing</h1>
          <p>
            Manage audiences, campaigns, automations, and analytics powered exclusively by ManyReach
            API V2.
          </p>
        </div>
        <div className="apphead-actions">
          <button
            type="button"
            className="btn secondary"
            disabled={!!busy || loading}
            onClick={() => loadAll('test_connection')}
          >
            <RefreshCw size={15} /> {loading ? 'Refreshing…' : 'Refresh'}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setTab('Campaigns');
              setWizardOpen(true);
              setWizardStep(1);
            }}
          >
            <Plus size={16} /> Create Campaign
          </button>
        </div>
      </div>

      {!loading && !manyreach.connected && (
        <div className="em-banner error" role="alert">
          <div>
            <strong>ManyReach API not connected:</strong>{' '}
            {manyreach.error || 'Configure MANYREACH_API_KEY in Supabase Edge Function secrets.'}
          </div>
          <button
            type="button"
            className="btn secondary"
            onClick={() => setTab('ManyReach Settings')}
          >
            Open Settings
          </button>
        </div>
      )}

      <div className="em-subnav" role="tablist" aria-label="Email marketing sections">
        {tabs.map(([key, Icon]) => (
          <button
            key={key}
            role="tab"
            type="button"
            aria-selected={tab === key}
            className={`em-tab ${tab === key ? 'active' : ''}`}
            onClick={() => setTab(key)}
          >
            <Icon size={15} />
            {key}
          </button>
        ))}
      </div>

      {/* 1. OVERVIEW */}
      {tab === 'Overview' && (
        <>
          <div className="em-kpis">
            <div className="card stat">
              <span className="smallblue">
                <Users size={18} />
              </span>
              <div className="statlabel">Eligible Contacts</div>
              <strong>{segmentCounts.all_eligible ?? 0}</strong>
              <small>{contacts.length} total stored</small>
            </div>
            <div className="card stat">
              <span className="smallblue">
                <Send size={18} />
              </span>
              <div className="statlabel">Campaigns</div>
              <strong>{allCampaigns.length}</strong>
              <small>{allCampaigns.filter((c) => c.status === 'Running').length} running</small>
            </div>
            <div className="card stat">
              <span className="smallblue">
                <Mail size={18} />
              </span>
              <div className="statlabel">Connected Senders</div>
              <strong>{manyreach.senders?.length || 0}</strong>
              <small>{manyreach.connected ? 'ManyReach V2 connected' : 'Disconnected'}</small>
            </div>
            <div className="card stat">
              <span className="smallblue">
                <Workflow size={18} />
              </span>
              <div className="statlabel">Active Automations</div>
              <strong>{automations.filter((a) => a.enabled).length}</strong>
              <small>{automations.length} workflows configured</small>
            </div>
          </div>

          <div className="em-grid-2">
            <div className="card adminpanel">
              <div className="em-card-head">
                <h3>Quick Actions</h3>
              </div>
              <div className="em-actions-row">
                <button
                  type="button"
                  className="btn"
                  disabled={!!busy}
                  onClick={() =>
                    runAction('sync_sources', async () => {
                      const res = await invoke('sync_sources');
                      setContacts(res.contacts || []);
                      notify(
                        `Synced ${res.imported || 0} contacts from website, workshop, and orders.`,
                      );
                    })
                  }
                >
                  <RefreshCw size={15} />{' '}
                  {busy === 'sync_sources' ? 'Syncing…' : 'Sync Website & Orders'}
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  disabled={!!busy || !manyreach.connected}
                  onClick={() =>
                    runAction('sync_manyreach', async () => {
                      const res = await invoke('sync_to_manyreach');
                      if (res.contacts) setContacts(res.contacts);
                      notify(`Synchronized ${res.synced || 0} eligible contacts to ManyReach.`);
                    })
                  }
                >
                  <Upload size={15} />{' '}
                  {busy === 'sync_manyreach' ? 'Pushing…' : 'Push Eligible to ManyReach'}
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => {
                    setTab('Campaigns');
                    setWizardOpen(true);
                    setWizardStep(1);
                  }}
                >
                  <Plus size={15} /> New Campaign
                </button>
              </div>
            </div>

            <div className="card adminpanel">
              <div className="em-card-head">
                <h3>Recent Marketing Audit Log</h3>
              </div>
              {auditLogs.length ? (
                <div style={{ display: 'grid', gap: 8 }}>
                  {auditLogs.slice(0, 6).map((log) => (
                    <div
                      key={log.id}
                      style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}
                    >
                      <span>
                        <b>{log.action}</b> {log.entity_id ? `(#${log.entity_id})` : ''}
                      </span>
                      <span className="muted">{new Date(log.created_at).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted">No marketing actions logged yet.</p>
              )}
            </div>
          </div>
        </>
      )}

      {/* 2. CAMPAIGNS & 6-STEP WIZARD */}
      {tab === 'Campaigns' && (
        <>
          {wizardOpen && (
            <div className="card adminpanel">
              <div className="em-card-head">
                <div>
                  <h2>Create ManyReach Campaign</h2>
                  <p className="muted">6-step verified campaign builder</p>
                </div>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => setWizardOpen(false)}
                >
                  Close Wizard
                </button>
              </div>

              <div className="em-wizard-steps">
                {[
                  [1, '1. Details'],
                  [2, '2. Audience'],
                  [3, '3. Editor'],
                  [4, '4. Preview & Test'],
                  [5, '5. Delivery'],
                  [6, '6. Confirm'],
                ].map(([num, label]) => (
                  <button
                    key={num}
                    type="button"
                    className={`em-step-pill ${wizardStep === num ? 'active' : wizardStep > Number(num) ? 'done' : ''}`}
                    onClick={() => setWizardStep(num as any)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {wizardStep === 1 && (
                <div className="em-form-grid">
                  <label className="em-field">
                    Internal Campaign Name
                    <input
                      className="em-input"
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      placeholder="e.g., Dec Workshop Follow-Up"
                    />
                  </label>
                  <label className="em-field">
                    Connected ManyReach Sender
                    <select
                      className="em-select"
                      value={draft.sender_id}
                      onChange={(e) => {
                        const s = (manyreach.senders || []).find(
                          (x: any) => String(x.senderId) === e.target.value,
                        );
                        setDraft({
                          ...draft,
                          sender_id: e.target.value,
                          sender_email: s?.email || '',
                          sender_name: s?.fromName || '3D Printing Millionaire',
                        });
                      }}
                    >
                      <option value="">Select sender account…</option>
                      {(manyreach.senders || []).map((s: any) => (
                        <option key={s.senderId} value={String(s.senderId)}>
                          {s.fromName ? `${s.fromName} <${s.email}>` : s.email}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="em-field" style={{ gridColumn: '1 / -1' }}>
                    Email Subject
                    <input
                      className="em-input"
                      value={draft.subject}
                      onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
                      placeholder="Subject line (supports {{FIRSTNAME}})"
                    />
                  </label>
                </div>
              )}

              {wizardStep === 2 && (
                <div style={{ display: 'grid', gap: 12 }}>
                  <div className="em-segment-grid">
                    {SEGMENT_DEFS.map((seg) => (
                      <button
                        key={seg.key}
                        type="button"
                        className={`em-segment-card ${draft.segment_key === seg.key ? 'selected' : ''}`}
                        style={{ textAlign: 'left', cursor: 'pointer' }}
                        onClick={() => setDraft({ ...draft, segment_key: seg.key })}
                      >
                        <div className="em-segment-count">{segmentCounts[seg.key] ?? 0}</div>
                        <strong>{seg.label}</strong>
                        <small className="muted">{seg.description}</small>
                      </button>
                    ))}
                  </div>
                  <div className="em-banner success">
                    <span>
                      Selected segment{' '}
                      <b>{SEGMENT_DEFS.find((s) => s.key === draft.segment_key)?.label}</b> has{' '}
                      <b>{eligibleContacts.length}</b> eligible recipients (duplicates,
                      unsubscribed, suppressed, and unconsented contacts excluded).
                    </span>
                  </div>
                </div>
              )}

              {wizardStep === 3 && (
                <div style={{ display: 'grid', gap: 10 }}>
                  <div className="em-toolbar">
                    <label className="em-field" style={{ minWidth: 240 }}>
                      Load Reusable Template
                      <select
                        className="em-select"
                        onChange={(e) => {
                          const tpl = templates.find((t) => t.slug === e.target.value);
                          if (tpl)
                            setDraft({ ...draft, subject: tpl.subject, body: tpl.html_body });
                        }}
                        defaultValue=""
                      >
                        <option value="" disabled>
                          Choose a template…
                        </option>
                        {templates.map((t) => (
                          <option key={t.slug} value={t.slug}>
                            {t.name} ({t.category})
                          </option>
                        ))}
                      </select>
                    </label>
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                        Insert ManyReach Personalization / Controls
                      </div>
                      <div className="em-var-chips">
                        {[
                          '{{FIRSTNAME}}',
                          '{{LASTNAME}}',
                          '{{CUSTOM1}}',
                          '{{UNSUBSCRIBE_LINK}}',
                        ].map((tok) => (
                          <button
                            key={tok}
                            type="button"
                            className="em-chip-btn"
                            onClick={() => insertVar(tok)}
                          >
                            {tok}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  <label className="em-field">
                    HTML Email Body
                    <textarea
                      className="em-textarea"
                      value={draft.body}
                      onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                    />
                  </label>
                </div>
              )}

              {wizardStep === 4 && (
                <div style={{ display: 'grid', gap: 14 }}>
                  <div className="em-toolbar">
                    <div className="em-actions-row">
                      <button
                        type="button"
                        className={`btn ${previewDevice === 'desktop' ? '' : 'secondary'}`}
                        onClick={() => setPreviewDevice('desktop')}
                      >
                        <Monitor size={15} /> Desktop
                      </button>
                      <button
                        type="button"
                        className={`btn ${previewDevice === 'mobile' ? '' : 'secondary'}`}
                        onClick={() => setPreviewDevice('mobile')}
                      >
                        <Smartphone size={15} /> Mobile
                      </button>
                    </div>
                    <div className="em-actions-row">
                      <input
                        className="em-input"
                        style={{ width: 240 }}
                        type="email"
                        value={testEmailAddress}
                        onChange={(e) => setTestEmailAddress(e.target.value)}
                        placeholder="admin@example.com"
                      />
                      <button
                        type="button"
                        className="btn secondary"
                        disabled={!!busy || !draft.sender_id}
                        onClick={() =>
                          runAction('send_test', async () => {
                            await invoke('send_test_email', {
                              sender_id: Number(draft.sender_id),
                              to_email: testEmailAddress,
                              subject: draft.subject,
                              body: draft.body,
                            });
                            notify(`Test email sent to ${testEmailAddress}.`);
                          })
                        }
                      >
                        <Send size={14} /> {busy === 'send_test' ? 'Sending…' : 'Send Test Email'}
                      </button>
                    </div>
                  </div>
                  <div className="em-preview-shell">
                    <iframe
                      title="Campaign email preview"
                      className={`em-preview-frame ${previewDevice}`}
                      sandbox=""
                      srcDoc={renderPersonalizedHtml(draft.body, eligibleContacts[0])}
                    />
                  </div>
                </div>
              )}

              {wizardStep === 5 && (
                <div style={{ display: 'grid', gap: 14 }}>
                  <div className="em-actions-row">
                    {[
                      ['draft', 'Save as Draft'],
                      ['now', 'Send Now'],
                      ['schedule', 'Schedule for Later'],
                    ].map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        className={`btn ${draft.delivery_mode === mode ? '' : 'secondary'}`}
                        onClick={() => setDraft({ ...draft, delivery_mode: mode as any })}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {draft.delivery_mode === 'schedule' && (
                    <div className="em-form-grid">
                      <label className="em-field">
                        Scheduled Date &amp; Time
                        <input
                          type="datetime-local"
                          className="em-input"
                          value={draft.scheduled_at}
                          onChange={(e) => setDraft({ ...draft, scheduled_at: e.target.value })}
                        />
                      </label>
                      <label className="em-field">
                        Time Zone
                        <input
                          className="em-input"
                          value={draft.schedule_timezone}
                          onChange={(e) =>
                            setDraft({ ...draft, schedule_timezone: e.target.value })
                          }
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}

              {wizardStep === 6 && (
                <div className="em-confirm-box">
                  <h3>Confirm Campaign Launch</h3>
                  <dl className="em-kv">
                    <dt>Campaign Name</dt>
                    <dd>{draft.name || '—'}</dd>
                    <dt>Sender</dt>
                    <dd>
                      {draft.sender_name} &lt;{draft.sender_email || 'Not selected'}&gt;
                    </dd>
                    <dt>Subject</dt>
                    <dd>{draft.subject || '—'}</dd>
                    <dt>Eligible Recipients</dt>
                    <dd>{eligibleContacts.length}</dd>
                    <dt>Delivery Mode</dt>
                    <dd>
                      {draft.delivery_mode === 'schedule'
                        ? `Scheduled (${draft.scheduled_at} ${draft.schedule_timezone})`
                        : draft.delivery_mode === 'now'
                          ? 'Send Immediately via ManyReach'
                          : 'Save as Draft'}
                    </dd>
                  </dl>
                  {draft.delivery_mode !== 'draft' && (
                    <label className="em-switch">
                      <input
                        type="checkbox"
                        checked={draft.confirmed}
                        onChange={(e) => setDraft({ ...draft, confirmed: e.target.checked })}
                      />
                      I confirm creating this campaign in ManyReach, enrolling{' '}
                      {eligibleContacts.length} eligible contacts, and starting delivery.
                    </label>
                  )}
                  <div className="em-actions-row">
                    <button
                      type="button"
                      className="btn"
                      disabled={!!busy || (draft.delivery_mode !== 'draft' && !draft.confirmed)}
                      onClick={() =>
                        runAction('launch', async () => {
                          const res = await invoke('launch_campaign', {
                            ...draft,
                            custom_contact_ids: selectedContactIds,
                          });
                          notify(
                            `Campaign "${res.campaign?.name}" saved with status ${res.campaign?.status}.`,
                          );
                          setWizardOpen(false);
                          await loadAll('status');
                        })
                      }
                    >
                      <CheckCircle2 size={15} />{' '}
                      {busy === 'launch'
                        ? 'Submitting to ManyReach…'
                        : draft.delivery_mode === 'draft'
                          ? 'Save Draft in ManyReach'
                          : 'Confirm & Launch Campaign'}
                    </button>
                  </div>
                </div>
              )}

              <div className="em-toolbar" style={{ marginTop: 18, marginBottom: 0 }}>
                <button
                  type="button"
                  className="btn secondary"
                  disabled={wizardStep === 1}
                  onClick={() => setWizardStep((s) => Math.max(1, s - 1) as any)}
                >
                  Previous
                </button>
                {wizardStep < 6 && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setWizardStep((s) => Math.min(6, s + 1) as any)}
                  >
                    Next Step
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="card tablewrap">
            <div className="admin-table-head">
              <h3>ManyReach Campaigns</h3>
              <span className="pill">{allCampaigns.length} total</span>
            </div>
            {allCampaigns.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Campaign</th>
                    <th>Sender</th>
                    <th>Status</th>
                    <th className="num">Enrolled</th>
                    <th className="num">Sent</th>
                    <th className="num">Opens</th>
                    <th className="align-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {allCampaigns.map((c: any) => (
                    <tr key={c.manyreach_campaign_id || c.name}>
                      <td>
                        <b className="admin-cell-title">{c.name}</b>
                        <div className="muted" style={{ fontSize: 12 }}>
                          {c.subject}
                        </div>
                      </td>
                      <td>{c.sender_email || '—'}</td>
                      <td>
                        <span
                          className={`pill ${c.status === 'Running' ? 'green' : c.status === 'Paused' ? 'amber' : 'blue'}`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="num">{c.prospectCount}</td>
                      <td className="num">{c.sentCount}</td>
                      <td className="num">{c.openCount}</td>
                      <td className="align-right">
                        <div className="em-actions-row" style={{ justifyContent: 'flex-end' }}>
                          {c.status !== 'Running' ? (
                            <button
                              type="button"
                              className="btn secondary"
                              disabled={!!busy}
                              onClick={() =>
                                runAction(`start-${c.manyreach_campaign_id}`, async () => {
                                  await invoke('start_campaign', {
                                    manyreach_campaign_id: c.manyreach_campaign_id,
                                  });
                                  notify('Campaign started.');
                                  await loadAll('status');
                                })
                              }
                            >
                              <Play size={13} /> Start
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn secondary"
                              disabled={!!busy}
                              onClick={() =>
                                runAction(`pause-${c.manyreach_campaign_id}`, async () => {
                                  await invoke('pause_campaign', {
                                    manyreach_campaign_id: c.manyreach_campaign_id,
                                  });
                                  notify('Campaign paused.');
                                  await loadAll('status');
                                })
                              }
                            >
                              <Pause size={13} /> Pause
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn secondary"
                            onClick={() => {
                              setSelectedAnalyticsCampaignId(String(c.manyreach_campaign_id));
                              setTab('Analytics');
                            }}
                          >
                            <BarChart3 size={13} /> Stats
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="admin-inline-empty">
                No campaigns yet. Click “Create Campaign” to build your first ManyReach campaign.
              </div>
            )}
          </div>
        </>
      )}

      {/* 3. CONTACTS */}
      {tab === 'Contacts' && (
        <>
          <div className="card adminpanel">
            <div className="em-card-head">
              <div>
                <h3>Contact Synchronization &amp; Suppression</h3>
                <p className="muted">
                  Deduplicated by email. Only consented, active contacts are synced to ManyReach.
                </p>
              </div>
              <div className="em-actions-row">
                <button
                  type="button"
                  className="btn secondary"
                  disabled={!!busy}
                  onClick={() =>
                    runAction('sync_sources', async () => {
                      const res = await invoke('sync_sources');
                      setContacts(res.contacts || []);
                      notify(`Imported/updated ${res.imported || 0} contacts.`);
                    })
                  }
                >
                  <RefreshCw size={14} /> Sync Website &amp; Orders
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={!!busy || !manyreach.connected}
                  onClick={() =>
                    runAction('sync_manyreach', async () => {
                      const res = await invoke('sync_to_manyreach', {
                        contact_ids: selectedContactIds.length ? selectedContactIds : undefined,
                      });
                      if (res.contacts) setContacts(res.contacts);
                      notify(`Synced ${res.synced || 0} contacts to ManyReach.`);
                    })
                  }
                >
                  <Upload size={14} />{' '}
                  {selectedContactIds.length
                    ? `Sync Selected (${selectedContactIds.length})`
                    : 'Sync All Eligible to ManyReach'}
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => setShowImport((v) => !v)}
                >
                  <Plus size={14} /> Add / Import
                </button>
              </div>
            </div>

            {showImport && (
              <div className="em-confirm-box" style={{ marginBottom: 14 }}>
                <div className="em-form-grid">
                  <label className="em-field">
                    Email
                    <input
                      className="em-input"
                      value={newContact.email}
                      onChange={(e) => setNewContact({ ...newContact, email: e.target.value })}
                      placeholder="name@example.com"
                    />
                  </label>
                  <label className="em-field">
                    First Name
                    <input
                      className="em-input"
                      value={newContact.first_name}
                      onChange={(e) => setNewContact({ ...newContact, first_name: e.target.value })}
                    />
                  </label>
                  <label className="em-field">
                    Source Type
                    <select
                      className="em-select"
                      value={newContact.source_type}
                      onChange={(e) =>
                        setNewContact({ ...newContact, source_type: e.target.value })
                      }
                    >
                      <option value="newsletter_subscriber">Newsletter Subscriber</option>
                      <option value="workshop_registration">Workshop Registration</option>
                      <option value="workshop_attendee">Workshop Attendee</option>
                      <option value="manual_import">Manual Import</option>
                    </select>
                  </label>
                  <label className="em-switch" style={{ alignSelf: 'end', minHeight: 40 }}>
                    <input
                      type="checkbox"
                      checked={newContact.marketing_consent}
                      onChange={(e) =>
                        setNewContact({ ...newContact, marketing_consent: e.target.checked })
                      }
                    />
                    Marketing Consent Given
                  </label>
                </div>
                <div className="em-actions-row">
                  <button
                    type="button"
                    className="btn"
                    disabled={!!busy}
                    onClick={() =>
                      runAction('add_contact', async () => {
                        const res = await invoke('add_contact', { contact: newContact });
                        setContacts(res.contacts || []);
                        setNewContact({
                          email: '',
                          first_name: '',
                          last_name: '',
                          source_type: 'newsletter_subscriber',
                          marketing_consent: true,
                        });
                        notify('Contact saved.');
                      })
                    }
                  >
                    Add Contact
                  </button>
                </div>
                <label className="em-field">
                  Bulk Import (one per line: <code>email, first_name, last_name</code>)
                  <textarea
                    className="em-textarea"
                    style={{ minHeight: 90 }}
                    value={bulkImportText}
                    onChange={(e) => setBulkImportText(e.target.value)}
                    placeholder="alex@example.com, Alex, Morgan"
                  />
                </label>
                <div className="em-actions-row">
                  <button
                    type="button"
                    className="btn secondary"
                    disabled={!!busy || !bulkImportText.trim()}
                    onClick={() =>
                      runAction('bulk_import', async () => {
                        const rows = bulkImportText.split(/\r?\n/).map((line) => {
                          const [email, first_name, last_name] = line
                            .split(',')
                            .map((s) => s?.trim() || '');
                          return {
                            email,
                            first_name,
                            last_name,
                            source_type: 'manual_import',
                            marketing_consent: true,
                          };
                        });
                        const res = await invoke('import_contacts', { contacts: rows });
                        setContacts(res.contacts || []);
                        setBulkImportText('');
                        notify(`Imported ${res.imported || 0} valid contacts.`);
                      })
                    }
                  >
                    Import CSV Lines
                  </button>
                </div>
              </div>
            )}

            <div className="em-toolbar">
              <input
                className="em-input"
                style={{ maxWidth: 300 }}
                placeholder="Search email, name, source…"
                value={contactSearch}
                onChange={(e) => setContactSearch(e.target.value)}
              />
              <div className="em-actions-row">
                {[
                  ['all', 'All'],
                  ['eligible', 'Eligible'],
                  ['synced', 'Synced'],
                  ['failed', 'Failed'],
                  ['unsubscribed', 'Suppressed'],
                ].map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    className={`btn ${contactFilter === k ? '' : 'secondary'}`}
                    onClick={() => setContactFilter(k)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {selectedContactIds.length > 0 && (
              <div className="em-bulk-bar" role="region" aria-label="Bulk contact actions">
                <div className="em-bulk-count">
                  <CheckCircle2 size={15} aria-hidden="true" />
                  <span>
                    <b>{selectedContactIds.length}</b> selected
                  </span>
                </div>
                <div className="em-actions-row">
                  <button
                    type="button"
                    className="btn"
                    disabled={!!busy}
                    onClick={() =>
                      runAction('bulk_grant', async () => {
                        const res = await invoke('bulk_update_contacts', {
                          ids: selectedContactIds,
                          marketing_consent: true,
                        });
                        setContacts(res.contacts || []);
                        notify(
                          `Granted consent to ${res.updated || 0} active contact(s) (suppressed/unsubscribed skipped).`,
                        );
                      })
                    }
                  >
                    {busy === 'bulk_grant'
                      ? 'Updating…'
                      : `Grant Consent (${selectedContactIds.length})`}
                  </button>
                  <button
                    type="button"
                    className="btn secondary"
                    disabled={!!busy}
                    onClick={() =>
                      runAction('bulk_revoke', async () => {
                        const res = await invoke('bulk_update_contacts', {
                          ids: selectedContactIds,
                          marketing_consent: false,
                        });
                        setContacts(res.contacts || []);
                        notify(`Revoked consent for ${res.updated || 0} contact(s).`);
                      })
                    }
                  >
                    Revoke Consent
                  </button>
                  <button
                    type="button"
                    className="btn secondary"
                    disabled={!!busy || !manyreach.connected}
                    onClick={() =>
                      runAction('sync_manyreach', async () => {
                        const res = await invoke('sync_to_manyreach', {
                          contact_ids: selectedContactIds,
                        });
                        if (res.contacts) setContacts(res.contacts);
                        notify(`Synced ${res.synced || 0} eligible contact(s) to ManyReach.`);
                      })
                    }
                  >
                    <Upload size={14} /> Sync to ManyReach
                  </button>
                  <button
                    type="button"
                    className="em-chip-btn"
                    onClick={() => setSelectedContactIds([])}
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th style={{ width: 32 }}>
                      <input
                        type="checkbox"
                        aria-label="Select all filtered contacts"
                        checked={
                          filteredContacts.length > 0 &&
                          filteredContacts.every((c) => selectedContactIds.includes(c.id))
                        }
                        onChange={(e) => {
                          if (e.target.checked)
                            setSelectedContactIds(filteredContacts.map((c) => c.id));
                          else setSelectedContactIds([]);
                        }}
                      />
                    </th>
                    <th>Contact</th>
                    <th>Source &amp; Status</th>
                    <th>Consent</th>
                    <th>ManyReach Sync</th>
                    <th className="align-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredContacts.slice(0, 150).map((c) => (
                    <tr key={c.id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedContactIds.includes(c.id)}
                          onChange={(e) => {
                            setSelectedContactIds((prev) =>
                              e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id),
                            );
                          }}
                        />
                      </td>
                      <td>
                        <b>{[c.first_name, c.last_name].filter(Boolean).join(' ') || '—'}</b>
                        <div className="muted" style={{ fontSize: 12 }}>
                          {c.email}
                        </div>
                      </td>
                      <td>
                        <span className="pill">{c.source_type}</span>{' '}
                        {c.workshop_status !== 'none' && (
                          <span className="pill blue">workshop: {c.workshop_status}</span>
                        )}
                      </td>
                      <td>
                        {c.unsubscribed || c.suppressed ? (
                          <span className="pill red">
                            {c.unsubscribed ? 'Unsubscribed' : 'Suppressed'}
                          </span>
                        ) : c.marketing_consent ? (
                          <span className="pill green">Consented</span>
                        ) : (
                          <span className="pill amber">No Consent</span>
                        )}
                      </td>
                      <td>
                        <span
                          className={`pill ${c.sync_status === 'synced' ? 'green' : c.sync_status === 'failed' ? 'red' : ''}`}
                        >
                          {c.sync_status}
                        </span>
                        {c.last_synced_at && (
                          <div className="muted" style={{ fontSize: 11 }}>
                            {new Date(c.last_synced_at).toLocaleDateString()}
                          </div>
                        )}
                      </td>
                      <td className="align-right">
                        <div className="em-actions-row" style={{ justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="btn secondary"
                            onClick={() =>
                              runAction(`consent-${c.id}`, async () => {
                                const res = await invoke('update_contact', {
                                  id: c.id,
                                  marketing_consent: !c.marketing_consent,
                                });
                                setContacts((prev) =>
                                  prev.map((x) => (x.id === c.id ? res.contact : x)),
                                );
                              })
                            }
                          >
                            {c.marketing_consent ? 'Revoke Consent' : 'Grant Consent'}
                          </button>
                          <button
                            type="button"
                            className="btn secondary"
                            onClick={() =>
                              runAction(`unsub-${c.id}`, async () => {
                                const res = await invoke('update_contact', {
                                  id: c.id,
                                  unsubscribed: !c.unsubscribed,
                                });
                                setContacts((prev) =>
                                  prev.map((x) => (x.id === c.id ? res.contact : x)),
                                );
                              })
                            }
                          >
                            {c.unsubscribed ? 'Resubscribe' : 'Unsubscribe'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* 4. AUDIENCE SEGMENTS */}
      {tab === 'Audience Segments' && (
        <div className="em-segment-grid">
          {SEGMENT_DEFS.map((seg) => (
            <div key={seg.key} className="em-segment-card">
              <div>
                <div className="em-segment-count">{segmentCounts[seg.key] ?? 0}</div>
                <strong style={{ display: 'block', marginTop: 4 }}>{seg.label}</strong>
                <p className="muted" style={{ fontSize: 13, margin: '6px 0 0' }}>
                  {seg.description}
                </p>
              </div>
              <button
                type="button"
                className="btn secondary"
                onClick={() => {
                  setDraft((prev) => ({ ...prev, segment_key: seg.key }));
                  setTab('Campaigns');
                  setWizardOpen(true);
                  setWizardStep(2);
                }}
              >
                Use in Campaign
              </button>
            </div>
          ))}
        </div>
      )}

      {/* 5. EMAIL TEMPLATES */}
      {tab === 'Email Templates' && (
        <div className="em-grid-2">
          <div className="card adminpanel">
            <div className="em-card-head">
              <h3>Reusable Templates ({templates.length})</h3>
            </div>
            <div style={{ display: 'grid', gap: 8 }}>
              {templates.map((t) => (
                <button
                  key={t.slug}
                  type="button"
                  className={`em-step-pill ${activeTemplate.slug === t.slug ? 'active' : ''}`}
                  onClick={() => setActiveTemplate(t)}
                >
                  <FileText size={15} />
                  <div>
                    <div style={{ fontWeight: 700 }}>{t.name}</div>
                    <div className="muted" style={{ fontSize: 11 }}>
                      {t.category}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="card adminpanel" style={{ display: 'grid', gap: 12 }}>
            <div className="em-card-head">
              <h3>{activeTemplate.name}</h3>
              <div className="em-actions-row">
                <button
                  type="button"
                  className={`btn ${templatePreviewMode === 'desktop' ? '' : 'secondary'}`}
                  onClick={() => setTemplatePreviewMode('desktop')}
                >
                  <Monitor size={14} /> Desktop
                </button>
                <button
                  type="button"
                  className={`btn ${templatePreviewMode === 'mobile' ? '' : 'secondary'}`}
                  onClick={() => setTemplatePreviewMode('mobile')}
                >
                  <Smartphone size={14} /> Mobile
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setDraft((prev) => ({
                      ...prev,
                      subject: activeTemplate.subject,
                      body: activeTemplate.html_body,
                    }));
                    setTab('Campaigns');
                    setWizardOpen(true);
                    setWizardStep(3);
                  }}
                >
                  Use in Campaign
                </button>
              </div>
            </div>
            <label className="em-field">
              Subject
              <input
                className="em-input"
                value={activeTemplate.subject}
                onChange={(e) => setActiveTemplate({ ...activeTemplate, subject: e.target.value })}
              />
            </label>
            <div className="em-preview-shell">
              <iframe
                title="Template preview"
                className={`em-preview-frame ${templatePreviewMode}`}
                sandbox=""
                srcDoc={renderPersonalizedHtml(activeTemplate.html_body, contacts[0])}
              />
            </div>
            <label className="em-field">
              HTML Source
              <textarea
                className="em-textarea"
                value={activeTemplate.html_body}
                onChange={(e) =>
                  setActiveTemplate({ ...activeTemplate, html_body: e.target.value })
                }
              />
            </label>
            <div>
              <button
                type="button"
                className="btn secondary"
                disabled={!!busy}
                onClick={() =>
                  runAction('save_template', async () => {
                    const res = await invoke('save_template', activeTemplate as any);
                    setTemplates((prev) =>
                      prev.map((t) => (t.slug === res.template.slug ? res.template : t)),
                    );
                    notify('Template saved.');
                  })
                }
              >
                Save Template Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. AUTOMATIONS */}
      {tab === 'Automations' && (
        <div style={{ display: 'grid', gap: 14 }}>
          <div className="em-banner">
            <div>
              <strong>Transactional Email Separation:</strong> Payment receipts, login credentials,
              password resets, OTPs, and course-access emails remain on your dedicated transactional
              SMTP infrastructure and are never routed through marketing automations.
            </div>
          </div>
          {automations.map((auto) => (
            <div key={auto.key} className="card adminpanel">
              <div className="em-card-head">
                <div>
                  <span className="pill blue" style={{ marginBottom: 6 }}>
                    {auto.category.replace('_', ' ').toUpperCase()}
                  </span>
                  <h3>{auto.title}</h3>
                  <p className="muted" style={{ margin: '4px 0 0' }}>
                    {auto.description}
                  </p>
                </div>
                <label className="em-switch">
                  <input
                    type="checkbox"
                    checked={Boolean(auto.enabled)}
                    onChange={(e) =>
                      runAction(`auto-${auto.key}`, async () => {
                        const res = await invoke('save_automation', {
                          ...auto,
                          enabled: e.target.checked,
                        });
                        setAutomations((prev) =>
                          prev.map((a) => (a.key === auto.key ? res.automation : a)),
                        );
                        notify(`Automation ${e.target.checked ? 'enabled' : 'disabled'}.`);
                      })
                    }
                  />
                  {auto.enabled ? 'Enabled' : 'Disabled'}
                </label>
              </div>
              <div className="em-toolbar" style={{ marginBottom: 0 }}>
                <label className="em-field" style={{ minWidth: 280 }}>
                  Mapped ManyReach Campaign
                  <select
                    className="em-select"
                    value={auto.manyreach_campaign_id || ''}
                    onChange={(e) =>
                      runAction(`map-${auto.key}`, async () => {
                        const cid = e.target.value ? Number(e.target.value) : null;
                        const mrCamp = (manyreach.campaigns || []).find(
                          (c: any) => c.campaignId === cid,
                        );
                        const res = await invoke('save_automation', {
                          ...auto,
                          manyreach_campaign_id: cid,
                          manyreach_campaign_name: mrCamp?.name || null,
                        });
                        setAutomations((prev) =>
                          prev.map((a) => (a.key === auto.key ? res.automation : a)),
                        );
                        notify('Automation campaign mapping saved.');
                      })
                    }
                  >
                    <option value="">Select a ManyReach campaign…</option>
                    {(manyreach.campaigns || []).map((c: any) => (
                      <option key={c.campaignId} value={c.campaignId}>
                        {c.name} ({c.status})
                      </option>
                    ))}
                  </select>
                </label>
                <div className="em-actions-row">
                  <span className="muted" style={{ fontSize: 13 }}>
                    Enrolled: <b>{auto.enrolled_count || 0}</b>
                    {auto.last_run_at
                      ? ` · Last run: ${new Date(auto.last_run_at).toLocaleString()}`
                      : ''}
                  </span>
                  <button
                    type="button"
                    className="btn secondary"
                    disabled={!!busy || !auto.enabled || !auto.manyreach_campaign_id}
                    onClick={() =>
                      runAction(`run-${auto.key}`, async () => {
                        const res = await invoke('run_automation', { key: auto.key });
                        if (res.automation) {
                          setAutomations((prev) =>
                            prev.map((a) => (a.key === auto.key ? res.automation : a)),
                          );
                        }
                        notify(
                          `Enrolled ${res.enrolled || 0} new eligible contacts (duplicates prevented).`,
                        );
                      })
                    }
                  >
                    <Play size={14} /> Run Enrollment Now
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 7. ANALYTICS */}
      {tab === 'Analytics' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card adminpanel">
            <div className="em-toolbar">
              <div className="em-actions-row">
                <select
                  className="em-select"
                  style={{ minWidth: 240 }}
                  value={selectedAnalyticsCampaignId}
                  onChange={(e) => setSelectedAnalyticsCampaignId(e.target.value)}
                >
                  <option value="">Select campaign…</option>
                  {allCampaigns.map((c: any) => (
                    <option key={c.manyreach_campaign_id} value={String(c.manyreach_campaign_id)}>
                      {c.name} ({c.status})
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  className="em-input"
                  style={{ width: 150 }}
                  value={analyticsDateStart}
                  onChange={(e) => setAnalyticsDateStart(e.target.value)}
                />
                <input
                  type="date"
                  className="em-input"
                  style={{ width: 150 }}
                  value={analyticsDateEnd}
                  onChange={(e) => setAnalyticsDateEnd(e.target.value)}
                />
              </div>
              <div className="em-actions-row">
                <button
                  type="button"
                  className="btn"
                  disabled={!!busy || !selectedAnalyticsCampaignId}
                  onClick={() => handleFetchAnalytics(true)}
                >
                  <RefreshCw size={14} /> {busy === 'analytics' ? 'Loading…' : 'Refresh Stats'}
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  disabled={!analyticsData?.campaign}
                  onClick={exportAnalyticsCsv}
                >
                  <Download size={14} /> Export CSV
                </button>
              </div>
            </div>

            {analyticsData?.campaign ? (
              <>
                <div className="em-kpis" style={{ marginBottom: 16 }}>
                  <div className="card stat">
                    <div className="statlabel">Status</div>
                    <strong>{analyticsData.campaign.status}</strong>
                    <small>ManyReach live state</small>
                  </div>
                  <div className="card stat">
                    <div className="statlabel">Enrolled</div>
                    <strong>{analyticsData.campaign.prospectCount ?? 0}</strong>
                    <small>{analyticsData.campaign.activeProspectCount ?? 0} active</small>
                  </div>
                  <div className="card stat">
                    <div className="statlabel">Sent</div>
                    <strong>{analyticsData.campaign.sentCount ?? 0}</strong>
                    <small>Confirmed dispatches</small>
                  </div>
                  <div className="card stat">
                    <div className="statlabel">Opened</div>
                    <strong>{analyticsData.campaign.openCount ?? 0}</strong>
                    <small>Unique/tracked opens</small>
                  </div>
                  <div className="card stat">
                    <div className="statlabel">Clicked</div>
                    <strong>{analyticsData.campaign.clickCount ?? 0}</strong>
                    <small>Link clicks</small>
                  </div>
                  <div className="card stat">
                    <div className="statlabel">Replies</div>
                    <strong>{analyticsData.campaign.replyCount ?? 0}</strong>
                    <small>Responses</small>
                  </div>
                  <div className="card stat">
                    <div className="statlabel">Bounced</div>
                    <strong>
                      {(analyticsData.campaign.bounceCount ?? 0) +
                        (analyticsData.campaign.softBounceCount ?? 0)}
                    </strong>
                    <small>Hard + soft bounces</small>
                  </div>
                  <div className="card stat">
                    <div className="statlabel">Unsubscribed</div>
                    <strong>{sumSeries(analyticsData.stats?.unspamSeries)}</strong>
                    <small>Opt-outs</small>
                  </div>
                </div>

                <h4>Campaign Recipients &amp; Delivery Inspection</h4>
                <div className="tablewrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Email</th>
                        <th>Status</th>
                        <th>Active</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(analyticsData.prospects || []).slice(0, 50).map((p: any, idx: number) => (
                        <tr key={p.prospectId || p.email || idx}>
                          <td>{p.email}</td>
                          <td>
                            <span
                              className={`pill ${/Bounce|Invalid|Unsub|Blacklisted/i.test(p.sendingStatus || '') ? 'red' : 'blue'}`}
                            >
                              {p.sendingStatus || 'Unknown'}
                            </span>
                          </td>
                          <td>{p.sendingActive === false ? 'Stopped' : 'Active'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <p className="muted">
                Select a campaign and click “Refresh Stats” to load live ManyReach analytics.
              </p>
            )}
          </div>
        </div>
      )}

      {/* 8. MANYREACH SETTINGS */}
      {tab === 'ManyReach Settings' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card adminpanel">
            <div className="em-card-head">
              <div>
                <h3>ManyReach API V2 Connection</h3>
                <p className="muted">
                  Authenticated server-side via <code>MANYREACH_API_KEY</code>. The API key is never
                  sent to the browser.
                </p>
              </div>
              <button
                type="button"
                className="btn"
                disabled={loading}
                onClick={() => loadAll('test_connection')}
              >
                <RefreshCw size={14} /> Test Connection
              </button>
            </div>
            <dl className="em-kv">
              <dt>Connection Status</dt>
              <dd>
                {manyreach.connected ? (
                  <span className="pill green">
                    Connected ({manyreach.account?.title || 'Account'})
                  </span>
                ) : (
                  <span className="pill red">Disconnected</span>
                )}
              </dd>
              <dt>Last Sync Time</dt>
              <dd>
                {settings.last_sync_at ? new Date(settings.last_sync_at).toLocaleString() : 'Never'}
              </dd>
              <dt>Integration Errors</dt>
              <dd>{manyreach.error || settings.last_error || 'None'}</dd>
            </dl>
          </div>

          <div className="card adminpanel">
            <div className="em-card-head">
              <h3>Connected Sender Accounts ({manyreach.senders?.length || 0})</h3>
            </div>
            {manyreach.senders?.length ? (
              <div style={{ display: 'grid', gap: 12 }}>
                <label className="em-field" style={{ maxWidth: 420 }}>
                  Default Sender Account
                  <select
                    className="em-select"
                    value={settings.default_sender_id || ''}
                    onChange={(e) =>
                      runAction('save_settings', async () => {
                        const s = manyreach.senders.find(
                          (x: any) => String(x.senderId) === e.target.value,
                        );
                        const res = await invoke('save_settings', {
                          default_sender_id: s?.senderId || null,
                          default_sender_email: s?.email || null,
                          default_sender_name: s?.fromName || null,
                        });
                        setSettings(res.settings);
                        notify('Default sender updated.');
                      })
                    }
                  >
                    <option value="">Select default sender…</option>
                    {manyreach.senders.map((s: any) => (
                      <option key={s.senderId} value={s.senderId}>
                        {s.fromName} &lt;{s.email}&gt;
                      </option>
                    ))}
                  </select>
                </label>
                <div className="tablewrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Sender</th>
                        <th>Type</th>
                        <th>Daily Limit</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {manyreach.senders.map((s: any) => (
                        <tr key={s.senderId}>
                          <td>
                            <b>{s.fromName || '—'}</b>
                            <div className="muted" style={{ fontSize: 12 }}>
                              {s.email}
                            </div>
                          </td>
                          <td>{s.accountType}</td>
                          <td>{s.dailyLimit ?? '—'}</td>
                          <td>
                            {s.disconnected ? (
                              <span className="pill red">Disconnected</span>
                            ) : s.paused ? (
                              <span className="pill amber">Paused</span>
                            ) : (
                              <span className="pill green">Active</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="em-banner">
                <div>
                  <AlertTriangle
                    size={16}
                    style={{ verticalAlign: 'text-bottom', marginRight: 6 }}
                  />
                  <strong>No sending mailbox connected in ManyReach.</strong> Log in to your
                  ManyReach dashboard → <em>Senders</em> → connect a Google, Microsoft, or Custom
                  SMTP mailbox, then click <b>Test Connection</b> above.
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
