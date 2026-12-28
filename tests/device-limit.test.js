import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const migration = fs.readFileSync(
  new URL('../supabase/migrations/202612190005_device_session_limit.sql', import.meta.url),
  'utf8',
);
const devices = fs.readFileSync(
  new URL('../src/features/auth/devices.js', import.meta.url),
  'utf8',
);
const gate = fs.readFileSync(
  new URL('../src/features/auth/DeviceLimitGate.jsx', import.meta.url),
  'utf8',
);
const app = fs.readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');

test('device limit migration locks down user_devices table and enforces max 2 devices atomically', () => {
  assert.match(migration, /create table if not exists public\.user_devices/);
  assert.match(migration, /alter table public\.user_devices enable row level security;/);
  assert.match(
    migration,
    /revoke all on table public\.user_devices from public, anon, authenticated;/,
  );
  assert.match(migration, /v_max_devices constant integer := 2;/);
  assert.match(migration, /pg_advisory_xact_lock\(hashtextextended\(v_uid::text, 0\)\)/);
  assert.match(migration, /set search_path = ''/);
  assert.match(migration, /interval '30 days'/);

  for (const fn of [
    'register_user_device',
    'heartbeat_user_device',
    'replace_user_device',
    'unregister_user_device',
    'list_user_devices',
  ]) {
    assert.match(migration, new RegExp(`function public\\.${fn}\\(`));
    assert.match(
      migration,
      new RegExp(`revoke all on function public\\.${fn}\\([^)]*\\) from public, anon;`),
    );
    assert.match(
      migration,
      new RegExp(`grant execute on function public\\.${fn}\\([^)]*\\) to authenticated;`),
    );
  }
});

test('device client helper handles persistent ID, OS/browser label, and missing RPC gracefully', () => {
  assert.match(devices, /MAX_ACTIVE_DEVICES = 2/);
  assert.match(devices, /cf-device-id/);
  assert.match(devices, /isMissingDeviceRpc/);
  assert.match(devices, /PGRST202/);
  assert.match(devices, /42883/);
  assert.match(devices, /register_user_device/);
  assert.match(devices, /heartbeat_user_device/);
  assert.match(devices, /replace_user_device/);
  assert.match(devices, /unregister_user_device/);
  assert.match(devices, /list_user_devices/);
});

test('device gate and account active devices UI are responsive and accessible', () => {
  assert.match(gate, /role="dialog"/);
  assert.match(gate, /aria-modal="true"/);
  assert.match(gate, /Sign out & continue here/);
  assert.match(gate, /Cancel & sign out/);
  assert.match(gate, /Active devices/);
  assert.match(gate, /This device/);
});

test('app enforces 2-device limit in Auth, Protected, signout, heartbeat, and Account', () => {
  assert.match(app, /registerDevice\(db\)/);
  assert.match(app, /heartbeatDevice\(db\)/);
  assert.match(app, /replaceDevice\(db,oldDeviceId\)/);
  assert.match(app, /unregisterDevice\(db\)/);
  assert.match(app, /signOut\(\{scope:'local'\}\)/);
  assert.match(app, /<DeviceLimitGate/);
  assert.match(app, /<ActiveDevicesCard db=\{db\} notify=\{notify\}\/>/);
  assert.match(app, /const publicUser=deviceStatus==='allowed'\?user:null;/);
});

test('device listing qualifies the stale timestamp against the device table', () => {
  const fix = fs.readFileSync(
    new URL('../supabase/migrations/202612210005_list_user_devices.sql', import.meta.url),
    'utf8',
  );
  assert.match(
    fix,
    /delete from public\.user_devices as stale\s+where stale\.user_id = v_uid\s+and stale\.last_seen_at </,
  );
  assert.match(fix, /where d\.user_id = v_uid/);
  assert.doesNotMatch(gate, /202612190005_device_session_limit\.sql/);
});
