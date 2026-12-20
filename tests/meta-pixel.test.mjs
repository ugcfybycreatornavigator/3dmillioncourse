import test from 'node:test';
import assert from 'node:assert/strict';

test('Meta checkout, return aliases and refresh protection', async () => {
  const storage = new Map();
  const scripts = [];
  const redirects = [];
  globalThis.window = {};
  globalThis.document = { createElement: () => ({}), head: { appendChild: s => scripts.push(s) } };
  globalThis.location = { search: '', replace: url => redirects.push(url) };
  globalThis.sessionStorage = {
    getItem: key => storage.get(key),
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  };
  const { trackPage, openCheckout } = await import('../src/metaPixel.js');
  trackPage('landing');
  openCheckout('https://example.test/checkout', true);
  assert.equal(scripts.length, 1);
  scripts[0].onerror();
  await new Promise(resolve => setTimeout(resolve, 350));
  assert.deepEqual(redirects, ['https://example.test/checkout']);
  trackPage('thanks');
  const refreshed = await import('../src/metaPixel.js?reload');
  window = {};
  refreshed.trackPage('thanks');
  assert.deepEqual(window.fbq.queue.map(a => [...a]), [
    ['init', '1114141651676309'], ['track', 'PageView'],
  ]);
  refreshed.trackPage('checkout');
  refreshed.trackPage('thanks');
  assert.deepEqual(window.fbq.queue.map(a => [...a]).slice(2), [
    ['track', 'PageView'], ['track', 'InitiateCheckout'],
    ['track', 'PageView'], ['track', 'Purchase', { value: 5000, currency: 'INR' }],
  ]);
});
