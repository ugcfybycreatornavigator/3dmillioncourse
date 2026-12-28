import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { frameFileId } from '../src/integrations/frameio/links.js';
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const id = '93e4079d-0a8a-4bf3-96cd-e6a03c465e5e';
test('accept V4 File UUID', () => assert.equal(frameFileId(id), id));
test('accept Frame.io asset URL with UUID', () =>
  assert.equal(frameFileId('https://next.frame.io/projects/folder/files/' + id), id));
for (const value of [
  'https://f.io/aBcd',
  'https://frame.io/share/foo',
  'https://evil.com/files/' + id,
  'http://next.frame.io/files/' + id,
  'javascript:alert(1)',
  'https://next.frame.io/files/not-a-uuid',
])
  test('reject non-embeddable URL ' + value, () => assert.throws(() => frameFileId(value)));
test('backend requires server credentials and enrollment', () => {
  const s = read('../supabase/functions/frameio-link/index.ts');
  assert.match(s, /FRAMEIO_ACCESS_TOKEN/);
  assert.match(s, /frameio_user_can_open/);
  assert.match(s, /frameio_register_open/);
  assert.match(s, /media_links.original/);
  assert.match(s, /inline_url/);
});
test('student watches within 3dmillionaire instead of new tab', () => {
  const s = read('../src/main.jsx');
  assert.match(s, /<InlineFramePlayer/);
  assert.match(s, /<video key=\{asset.url\}/);
  assert.doesNotMatch(s, /window.open\('about:blank'/);
});
test('never presents embedded video as DRM', () => {
  const s = read('../src/Builder.jsx');
  assert.match(s, /not DRM-protected/i);
});
test('private file id storage remains RLS protected', () => {
  const s = read('../supabase/migrations/202612180003_frameio_links.sql');
  assert.match(s, /REVOKE ALL ON public.frameio_lesson_links FROM anon,authenticated/);
});
import { normalizeFrameShare } from '../src/integrations/frameio/links.js';
test('share URLs retain their case and selected video', () => {
  for (const url of ['https://f.io/yrwl_sB8', 'https://next.frame.io/share/' + id + '/view/' + id])
    assert.equal(normalizeFrameShare(' ' + url + ' '), url);
  for (const url of [
    'https://f.io.example.org/yrwl_sB8',
    'https://f.io@evil.com/yrwl_sB8',
    'http://f.io/yrwl_sB8',
    'https://f.io/foo/bar',
  ])
    assert.throws(() => normalizeFrameShare(url));
});

test('review viewer stays in the lesson and short links are resolved server-side', () => {
  const player = read('../src/main.jsx')
    .split('function InlineFramePlayer')[1]
    .split('function Learn()')[0];
  assert.match(player, /shareUrl\(asset\?\.share\)/);
  assert.match(player, /<iframe src=\{viewer\}/);
  assert.doesNotMatch(player, /target="_blank"|allow-top-navigation|allow-popups/);
  const handler = read('../supabase/functions/frameio-link/index.ts');
  assert.match(handler, /redirect:'manual'/);
  assert.match(handler, /shareUrl\(res.headers.get\('location'\)\)/);
});

import { viewerMark } from '../supabase/functions/_shared/viewer-mark.js';
test('account watermark is stable, distinguishes users and excludes full phone numbers', () => {
  const mark = viewerMark(id, '+91 98765 43210');
  assert.match(mark, /^ID \d{12,13} · ••3210$/);
  assert.ok(mark.startsWith(viewerMark(id, null)));
  assert.notEqual(viewerMark(id), viewerMark('12345678-90ab-4abc-915a-42abbbba5a98'));
  assert.equal(viewerMark(id, '3210'), mark);
});

import { tracePattern, columns, rows, phases } from '../src/integrations/frameio/trace.js';
test('viewer texture varies by account and phase and keeps local brightness balanced', () => {
  const mark = viewerMark(id);
  const cells = tracePattern(mark, 0);
  assert.equal(cells.length, columns * rows);
  assert.deepEqual(cells, tracePattern(mark, 0));
  assert.notDeepEqual(cells, tracePattern(mark + '9', 0));
  for (let phase = 1; phase < phases; phase++)
    assert.notDeepEqual(cells, tracePattern(mark, phase));
  for (let i = 0; i < cells.length; i += 2) {
    assert.equal(Math.abs(cells[i]), 1);
    assert.equal(cells[i] + cells[i + 1], 0);
  }
});

import { shareUrl } from '../supabase/functions/_shared/frame-share.js';
test('MEGA paste retains the key and flags and discards iframe attributes', () => {
  const url = 'https://mega.nz/embed/Ab_cD-12#' + 'X'.repeat(43);
  for (const src of [url, url + '!1a']) {
    assert.equal(normalizeFrameShare(src), src);
    assert.equal(
      normalizeFrameShare(
        `<iframe width="640" height="360" frameborder="0" src="${src}" allowfullscreen allow="autoplay;"></iframe>`,
      ),
      src,
    );
    assert.equal(shareUrl(src), src);
  }
  for (const invalid of [
    url.split('#')[0],
    url.replace('mega.nz', 'mega.nz.example.org'),
    url.replace('https', 'http'),
    url.replace('embed', 'file'),
    url + '<script>',
    '<iframe src="javascript:alert(1)"></iframe>',
  ]) {
    assert.throws(() => normalizeFrameShare(invalid));
    assert.equal(shareUrl(invalid), null);
  }
});

test('escaped MEGA iframe from chat survives editor and server validation', () => {
  const url = 'https://mega.nz/embed/siRUVQLa#' + 'k'.repeat(43) + '!1a';
  const paste =
    '\\<iframe width="640" height="360" frameborder="0" src="' +
    url.replace(':', '\\:') +
    '" allowfullscreen allow="autoplay;">\\</iframe>';
  assert.equal(shareUrl(normalizeFrameShare(paste)), url);
  assert.throws(() => normalizeFrameShare(paste.replace('mega.nz', 'mega.nz.example.org')));
});
