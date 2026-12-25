-- ManyReach V2 Email Marketing system tables, RLS policies, and default automations/templates.
-- Keeps transactional email infrastructure (communication_outbox, hosted_sales) completely separate.

create table if not exists public.marketing_settings (
  id int primary key default 1 check (id = 1),
  default_sender_id bigint,
  default_sender_email text,
  default_sender_name text,
  last_sync_at timestamptz,
  last_error text,
  updated_at timestamptz not null default now()
);

insert into public.marketing_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.marketing_contacts (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  first_name text,
  last_name text,
  source_type text not null default 'manual_import' check (
    source_type in (
      'workshop_registration',
      'workshop_attendee',
      'paid_student',
      'newsletter_subscriber',
      'registered_customer',
      'manual_import'
    )
  ),
  source_ref_id text,
  course_name text,
  enrollment_status text default 'prospect',
  workshop_status text not null default 'none' check (
    workshop_status in ('none', 'registered', 'attended', 'no_show')
  ),
  marketing_consent boolean not null default false,
  unsubscribed boolean not null default false,
  suppressed boolean not null default false,
  suppression_reason text,
  registration_date timestamptz,
  manyreach_prospect_id bigint,
  manyreach_list_id bigint,
  sync_status text not null default 'pending' check (
    sync_status in ('pending', 'synced', 'failed', 'skipped')
  ),
  sync_attempts int not null default 0,
  last_synced_at timestamptz,
  last_sync_error text,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists marketing_contacts_email_lower_uidx
  on public.marketing_contacts (lower(email));
create index if not exists marketing_contacts_sync_status_idx
  on public.marketing_contacts (sync_status, updated_at desc);
create index if not exists marketing_contacts_source_idx
  on public.marketing_contacts (source_type, workshop_status, marketing_consent);

create table if not exists public.marketing_templates (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  category text not null,
  subject text not null,
  html_body text not null,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.marketing_campaigns (
  id uuid primary key default gen_random_uuid(),
  manyreach_campaign_id bigint unique,
  name text not null,
  subject text not null,
  html_body text,
  sender_id bigint,
  sender_email text,
  sender_name text,
  segment_key text,
  recipient_count int not null default 0,
  status text not null default 'Draft',
  scheduled_at timestamptz,
  schedule_timezone text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.marketing_automations (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  category text not null check (
    category in ('workshop_marketing', 'course_marketing', 'lead_nurturing', 're_engagement')
  ),
  title text not null,
  description text not null,
  enabled boolean not null default false,
  manyreach_campaign_id bigint,
  manyreach_campaign_name text,
  sender_id bigint,
  template_id uuid references public.marketing_templates(id) on delete set null,
  last_run_at timestamptz,
  enrolled_count int not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.marketing_automation_enrollments (
  id uuid primary key default gen_random_uuid(),
  automation_key text not null references public.marketing_automations(key) on delete cascade,
  email text not null,
  manyreach_campaign_id bigint,
  enrolled_at timestamptz not null default now()
);

create unique index if not exists marketing_automation_enrollments_unique_idx
  on public.marketing_automation_enrollments (automation_key, lower(email));

create table if not exists public.marketing_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null,
  entity_type text,
  entity_id text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists marketing_audit_logs_created_idx
  on public.marketing_audit_logs (created_at desc);

insert into public.marketing_automations (key, category, title, description) values
  ('workshop_intro', 'workshop_marketing', 'Workshop Introduction & Announcements', 'Send upcoming workshop announcements and reminders to consented workshop leads.'),
  ('workshop_followup', 'workshop_marketing', 'Post-Workshop Follow-Up & Course Offer', 'Follow up with workshop attendees and non-attendees with course offers.'),
  ('course_updates', 'course_marketing', 'Course Updates & New Programs', 'Announce new lessons, training programs, and student engagement campaigns.'),
  ('lead_nurturing', 'lead_nurturing', '3D Printing Lead Nurturing', 'Deliver educational 3D printing resources, business opportunities, and follow-ups.'),
  ('re_engagement', 're_engagement', 'Inactive Lead Re-Engagement', 'Re-engage eligible inactive leads, past workshop participants, and unenrolled prospects.')
on conflict (key) do nothing;

-- Strict admin-only RLS across all marketing tables
alter table public.marketing_settings enable row level security;
alter table public.marketing_contacts enable row level security;
alter table public.marketing_templates enable row level security;
alter table public.marketing_campaigns enable row level security;
alter table public.marketing_automations enable row level security;
alter table public.marketing_automation_enrollments enable row level security;
alter table public.marketing_audit_logs enable row level security;

create policy marketing_settings_admin on public.marketing_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy marketing_contacts_admin on public.marketing_contacts
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy marketing_templates_admin on public.marketing_templates
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy marketing_campaigns_admin on public.marketing_campaigns
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy marketing_automations_admin on public.marketing_automations
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy marketing_automation_enrollments_admin on public.marketing_automation_enrollments
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy marketing_audit_logs_admin on public.marketing_audit_logs
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on
  public.marketing_settings,
  public.marketing_contacts,
  public.marketing_templates,
  public.marketing_campaigns,
  public.marketing_automations,
  public.marketing_automation_enrollments,
  public.marketing_audit_logs
from anon;

grant select, insert, update, delete on
  public.marketing_settings,
  public.marketing_contacts,
  public.marketing_templates,
  public.marketing_campaigns,
  public.marketing_automations,
  public.marketing_automation_enrollments,
  public.marketing_audit_logs
to authenticated;

grant all on
  public.marketing_settings,
  public.marketing_contacts,
  public.marketing_templates,
  public.marketing_campaigns,
  public.marketing_automations,
  public.marketing_automation_enrollments,
  public.marketing_audit_logs
to service_role;
