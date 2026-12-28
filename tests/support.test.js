import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const sql = read('supabase/migrations/202612210006_support.sql');
test('support is available in learner and admin navigation', () => {
  const app = read('src/main.jsx');
  assert.ok(app.includes("'/app/support'"));
  assert.ok(app.includes('aria-haspopup="dialog"'));
  assert.ok(app.includes('<SupportPopup open={supportOpen}'));
  assert.ok(app.includes('path="support" element={<Navigate'));
  assert.ok(!app.includes("to='/app/support'"));
  assert.ok(app.includes("section==='Support'?<Support admin"));
});
test('tickets and screenshots are private with authenticated RPC writes', () => {
  for (const name of ['tickets', 'messages', 'images'])
    assert.ok(sql.includes('alter table public.support_' + name + ' enable row level security'));
  assert.match(sql, /owner_id=\(select auth.uid\(\)\) or \(select public.is_admin\(\)\)/);
  assert.match(sql, /t.owner_id=auth.uid\(\) or public.is_admin\(\)/);
  assert.doesNotMatch(sql, /grant (?:insert|update|delete|all) on public.support_/i);
  assert.match(sql, /octet_length\(jpeg\) between 4 and 2097152/);
});
test('row pagination and ticket API names match the migration', () => {
  const api = read('src/features/support/api.js');
  assert.match(api, /\.range\(rows.length, rows.length \+ 199\)/);
  for (const name of ['support_send', 'support_image', 'support_status']) {
    assert.ok(api.includes('db.rpc("' + name + '"'));
    assert.ok(sql.includes('create function public.' + name + '('));
  }
});

test('VSL footer includes the income and Meta disclosures', () => {
  const landing = read('src/features/marketing/CourseLandingPage.tsx');
  const footer = landing.split('<footer className="vsl-disclaimer"')[1].split('</footer>')[0];
  assert.ok(footer.includes('course.transformation.disclaimer'));
  assert.ok(footer.includes('FACEBOOK_DISCLAIMER'));
});
