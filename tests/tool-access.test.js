import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const sql = read('supabase/migrations/202612210004_tool_access.sql');
const lab = read('src/features/lab/Lab.jsx');
const app = read('src/main.jsx');
const access = read('src/features/lab/ToolAccess.jsx');

test('all tools start locked, without resetting saved decisions on migration replay', () => {
  const ids = [
    'bento-builder',
    ...Array.from(lab.matchAll(/\{id:'([^']+)',name:/g), (m) => m[1]).slice(0, 7),
  ];
  const seed = sql
    .split('insert into public.tool_access(tool_id) values')[1]
    .split('on conflict do nothing')[0];
  assert.deepEqual(
    Array.from(seed.matchAll(/'([^']+)'/g), (m) => m[1]),
    ids,
  );
  assert.match(sql, /enabled boolean not null default false/);
  assert.match(sql, /on conflict do nothing/);
});
test('only admins may change availability and calculations require an open tool', () => {
  assert.match(sql, /enable row level security/);
  assert.match(sql, /grant update\(enabled\).*to authenticated/);
  assert.match(sql, /using \(public.is_admin\(\)\) with check \(public.is_admin\(\)\)/);
  assert.match(sql, /as restrictive[\s\S]+tool_id='print-cost' and enabled/);
});
test('public and learner tool pages check access before rendering editors', () => {
  assert.match(access, /snapshot\?\.path===pathname/);
  assert.match(access, /row.enabled===true/);
  assert.match(lab, /<ToolGate id=\{view\}>/);
  assert.match(app, /<ToolGate id="bento-builder"><React.Suspense/);
  assert.match(
    read('src/features/free/FreeTools.jsx'),
    /if\(!enabled\(tool\)\)return[\s\S]*<BentoPage/,
  );
});
