import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const { PGlite } = createRequire(process.argv[2] + '/package.json')('@electric-sql/pglite');
const db = new PGlite();
const sql = (name) => readFileSync('supabase/migrations/' + name + '.sql', 'utf8');
const core = sql('202612180002_core_hardening');
await db.exec(`create role service_role;create role anon;create role authenticated;
 create table crm_leads(id uuid primary key default gen_random_uuid(),email text, submitted_at timestamptz);
 create table orders(id uuid primary key);create table crm_messages(id uuid);
 ${core.slice(core.indexOf('create table if not exists public.communication_outbox'), core.indexOf('create index if not exists communication_outbox_due_idx'))}`);
await db.exec(sql('202612190009_enquiry_email'));
await db.exec("set role service_role;insert into crm_leads(email) values('test@example.invalid')");
const jobs = async () => (await db.query('select * from claim_enquiry_receipts()')).rows;
assert.equal((await jobs()).length, 0);
await db.exec('update crm_leads set submitted_at=now()');
await db.exec(
  "update crm_leads set submitted_at=now();insert into crm_leads(email,submitted_at) values('test@example.invalid',now())",
);
const result = await jobs();
assert.equal(result.length, 1);
assert.equal(result[0].destination, 'test@example.invalid');
assert.equal((await jobs()).length, 0);
await db.exec('reset role;set role anon');
await assert.rejects(jobs());
await db.close();
console.log(
  'PASS draft, submission, duplicate suppression, recipient, single claim, anonymous denial',
);
