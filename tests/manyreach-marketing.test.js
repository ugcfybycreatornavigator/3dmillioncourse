import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const read = (p) => readFileSync(path.join(root, p), 'utf8');

test('ManyReach API key is server-only and never exposed to browser', () => {
  const client = read('supabase/functions/_shared/manyreach.ts');
  const fn = read('supabase/functions/manyreach-marketing/index.ts');
  const panel = read('src/features/marketing/email/EmailMarketingPanel.tsx');
  const envExample = read('.env.example');

  assert.match(client, /X-API-Key/);
  assert.match(client, /MANYREACH_API_KEY/);
  assert.match(client, /Retry-After/);
  assert.match(client, /https:\/\/api\.manyreach\.com\/api\/v2/);
  assert.match(fn, /Administrator access required/);
  assert.doesNotMatch(panel, /VITE_MANYREACH|NEXT_PUBLIC_MANYREACH|X-API-Key/);
  assert.match(envExample, /^MANYREACH_API_KEY=$/m);
  assert.doesNotMatch(envExample, /VITE_MANYREACH_API_KEY/);
});

test('ManyReach migration locks down all marketing tables with admin RLS and deduplication', () => {
  const sql = read('supabase/migrations/202612250001_manyreach_email_marketing.sql');
  for (const tbl of [
    'marketing_settings',
    'marketing_contacts',
    'marketing_templates',
    'marketing_campaigns',
    'marketing_automations',
    'marketing_automation_enrollments',
    'marketing_audit_logs',
  ]) {
    assert.match(sql, new RegExp(`create table if not exists public\\.${tbl}`), tbl);
    assert.match(sql, new RegExp(`alter table public\\.${tbl} enable row level security`), tbl);
  }
  assert.match(sql, /marketing_contacts_email_lower_uidx/);
  assert.match(sql, /marketing_automation_enrollments_unique_idx/);
  assert.match(sql, /revoke all on[\s\S]*from anon/);
});

test('All 10 reusable ManyReach email templates include unsubscribe link and brand styling', () => {
  const tpl = read('src/features/marketing/email/emailTemplates.ts');
  const expectedSlugs = [
    'workshop-announcement',
    'workshop-reminder',
    'post-workshop-followup',
    'course-introduction',
    'course-promotional-offer',
    'educational-newsletter',
    'new-course-announcement',
    'student-re-engagement',
    '3d-printing-business-tips',
    'custom-marketing-email',
  ];
  for (const slug of expectedSlugs) {
    assert.ok(tpl.includes(`slug: '${slug}'`), `Missing template ${slug}`);
  }
  assert.match(tpl, /\{\{UNSUBSCRIBE_LINK\}\}/);
  assert.match(tpl, /\{\{FIRSTNAME\}\}/);
  assert.match(tpl, /#d9a841/);
});

test('Admin dashboard integrates Email Marketing with all 8 sections and 8 segments', () => {
  const main = read('src/main.jsx');
  const panel = read('src/features/marketing/email/EmailMarketingPanel.tsx');
  assert.ok(existsSync(path.join(root, 'src/features/marketing/email/EmailMarketingPanel.tsx')));
  assert.match(main, /\['Email Marketing',\s*Mail\]/);
  assert.match(main, /<EmailMarketingPanel/);

  for (const tab of [
    'Overview',
    'Campaigns',
    'Contacts',
    'Audience Segments',
    'Email Templates',
    'Automations',
    'Analytics',
    'ManyReach Settings',
  ]) {
    assert.ok(panel.includes(`'${tab}'`), `Missing tab ${tab}`);
  }

  for (const seg of [
    'all_eligible',
    'workshop_registrants',
    'workshop_attendees',
    'workshop_non_attendees',
    'paid_students',
    'prospective_students',
    'newsletter_subscribers',
    'custom',
  ]) {
    assert.ok(panel.includes(`'${seg}'`), `Missing segment ${seg}`);
  }
});
