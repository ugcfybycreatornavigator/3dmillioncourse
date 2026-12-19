import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const { PGlite } = createRequire(process.argv[2] + "/package.json")(
  "@electric-sql/pglite",
);
const db = new PGlite();
const uid = crypto.randomUUID(), course = crypto.randomUUID();
await db.exec(
  `create role anon;create role authenticated;create role service_role bypassrls;
create schema auth; create table auth.users(id uuid,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb,deleted_at timestamptz);
create table payment_webhook_events(event_id text primary key);
create table courses(id uuid primary key,price int,published boolean);
create table orders(user_id uuid,course_id uuid,gateway_order_id text unique,gateway_payment_id text unique,amount int,status text,buyer_email text,buyer_name text,buyer_phone text);
create table enrollments(user_id uuid,course_id uuid,primary key(user_id,course_id));
insert into courses values('${course}',100,true);
insert into auth.users values('${uid}','test@example.invalid',null,'{"hosted_student":true}',null);`,
);
await db.exec(
  readFileSync("supabase/migrations/202612190006_hosted.sql", "utf8"),
);
const x = {
  payment_id: "pay_A",
  order_id: "order_A",
  course_id: course,
  student: uid,
  email: "test@example.invalid",
  currency: "INR",
  amount: 100,
  state: "paid",
};
const commit = (patch = {}) =>
  db.query("select hosted_commit($1)", [JSON.stringify({ ...x, ...patch })]);
await assert.rejects(commit({ amount: 99 }));
assert.equal((await db.query("select * from hosted_sales")).rows.length, 0);
await Promise.all([commit(), commit()]);
await commit({ state: "failed" });
assert.equal((await db.query("select * from enrollments")).rows.length, 1);
assert.equal((await db.query("select * from orders")).rows.length, 1);
assert.equal((await db.query("select * from hosted_take()")).rows.length, 1);
assert.equal((await db.query("select * from hosted_take()")).rows.length, 0);
await db.exec(
  "update hosted_sales set last_attempt=now()-interval '11 minutes';select hosted_take()",
);
assert.equal(
  (await db.query("select mail from hosted_sales")).rows[0].mail,
  "review",
);
await db.exec(
  "update auth.users set email_confirmed_at=now(),raw_app_meta_data='{}'",
);
await commit({ payment_id: "pay_B", order_id: "order_B" });
assert.equal((await db.query("select * from enrollments")).rows.length, 1);
await db.exec("set role authenticated");
await assert.rejects(commit());
await assert.rejects(db.query("select * from hosted_sales"));
await db.close();
console.log(
  "PASS rollback, duplicate submissions, stale failure, single lease, interrupted send, existing account, restricted role",
);
