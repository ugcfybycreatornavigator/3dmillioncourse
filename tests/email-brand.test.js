import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { brandedEmail, sender } from '../supabase/functions/_shared/email-brand.ts';
import { welcome } from '../supabase/functions/_shared/welcome.ts';

test('outbox uses branded sender and preserves links and addresses', () => {
  assert.deepEqual(sender('hello@example.org'), {
    name: '3D Printing Millionaire',
    address: 'hello@example.org',
  });
  const mail = brandedEmail(
    'CourseFlow update',
    'Visit https://example.org/courseflow or email courseflow@example.org\nTeam 3D Printing Millionaire',
  );
  assert.equal(mail.subject, '3D Printing Millionaire update');
  assert.equal(
    mail.text,
    'Visit https://example.org/courseflow or email courseflow@example.org\nTeam 3D Printing Millionaire',
  );
  assert.equal(
    brandedEmail('We received your course enquiry', 'Thanks').subject,
    '3D Printing Millionaire | We received your course enquiry',
  );
});

test('welcome emails use the platform name in both formats', () => {
  const mail = welcome('Student', 'test@example.org', 'https://example.org');
  for (const part of [mail.subject, mail.html, mail.text])
    assert.match(part, /3D Printing Millionaire/);
});

test('auth templates preserve the required OTP and callback placeholders', () => {
  for (const key of [
    'confirmation',
    'magic_link',
    'invite',
    'recovery',
    'email_change',
    'reauthentication',
  ]) {
    const html = readFileSync('supabase/templates/' + key + '.html', 'utf8');
    assert.match(html, /3D Printing Millionaire/);
    if (key !== 'reauthentication') assert.ok(html.includes('{{ .ConfirmationURL }}'));
    if (!['recovery', 'invite'].includes(key)) assert.ok(html.includes('{{ .Token }}'));
  }
});
