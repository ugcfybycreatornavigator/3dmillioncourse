import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const migration = fs.readFileSync(
  new URL('../supabase/migrations/202612190007_admin_allowlist.sql', import.meta.url),
  'utf8',
);
const adminAuth = fs.readFileSync(
  new URL('../src/features/auth/AdminAuth.jsx', import.meta.url),
  'utf8',
);
const app = fs.readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');

test('admin allowlist migration securely restricts promotion to verified allowlisted emails', () => {
  assert.match(migration, /create table if not exists public\.admin_allowlist/);
  assert.match(migration, /alter table public\.admin_allowlist enable row level security;/);
  assert.match(
    migration,
    /revoke all on table public\.admin_allowlist from public, anon, authenticated;/,
  );
  assert.match(migration, /ugcfybycreatornavigator@gmail\.com/);
  assert.match(migration, /email_confirmed_at is not null/);
  assert.match(migration, /promote_allowlisted_admin/);
  assert.match(migration, /claim_admin_access/);
  assert.match(
    migration,
    /revoke all on function public\.claim_admin_access\(\) from public, anon;/,
  );
  assert.match(
    migration,
    /grant execute on function public\.claim_admin_access\(\) to authenticated;/,
  );
  assert.doesNotMatch(migration, /\bpassword\s*[:=]\s*["'][^"']+["']/i);
});

test('AdminAuth supports password login, email OTP login, and existing account verification without registration', () => {
  assert.match(adminAuth, /signInWithPassword/);
  assert.match(adminAuth, /signInWithOtp/);
  assert.match(adminAuth, /shouldCreateUser:\s*false/);
  assert.match(
    adminAuth,
    /verifyOtp\(\{\s*email:\s*pendingEmail,\s*token:\s*code,\s*type:\s*otpType\s*\}\)/,
  );
  assert.match(adminAuth, /const otpType = mode === 'verify-otp' \? 'email' : 'signup';/);
  assert.doesNotMatch(adminAuth, /db\.auth\.signUp\(|Create admin account/i);
  assert.match(adminAuth, /syncAdminAccess/);
  assert.match(adminAuth, /AdminAccessDenied/);
  assert.doesNotMatch(adminAuth, /\bpassword\s*[:=]\s*["'][^"']+["']/i);
});

test('app routes /admin/login and protects /admin/* with dedicated login and access denied state', () => {
  assert.match(app, /path="\/admin\/login" element=\{<AdminAuth/);
  assert.match(
    app,
    /path="\/admin\/\*" element=\{<Protected loginPath="\/admin\/login"><AdminShell\/><\/Protected>\}/,
  );
  assert.match(app, /<AdminAccessDenied/);
  assert.match(app, /refreshRole/);
  assert.doesNotMatch(app, /\bpassword\s*[:=]\s*["'][^"']+["']/i);
});
