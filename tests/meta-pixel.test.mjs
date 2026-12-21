import test from 'node:test';
import assert from 'node:assert/strict';

function setupEnv() {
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
  return { storage, scripts, redirects };
}

test('Meta checkout, return aliases and refresh protection', async () => {
  const { scripts, redirects } = setupEnv();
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
    ['init', '1114141651676309'], ['trackSingle', '1114141651676309', 'PageView'],
  ]);
  refreshed.trackPage('checkout');
  refreshed.trackPage('thanks');
  assert.deepEqual(window.fbq.queue.map(a => [...a]).slice(2), [
    ['trackSingle', '1114141651676309', 'PageView'],
    ['trackSingle', '1114141651676309', 'InitiateCheckout'],
    ['trackSingle', '1114141651676309', 'PageView'],
    ['trackSingle', '1114141651676309', 'Purchase', { value: 5000, currency: 'INR' }],
    ['init', '1158226827130720'],
    ['trackSingle', '1158226827130720', 'Lead'],
  ]);
});

test('Workshop pixel initializes only 1158226827130720 on /workshop and fires Lead on thank-you', async () => {
  const { scripts } = setupEnv();
  const mod = await import('../src/metaPixel.js?workshop');
  mod.trackPage('workshop');
  assert.equal(scripts.length, 1);
  assert.deepEqual(window.fbq.queue.map(a => [...a]), [
    ['init', '1158226827130720'],
    ['trackSingle', '1158226827130720', 'PageView'],
  ]);
  mod.trackPage('thanks');
  assert.deepEqual(window.fbq.queue.map(a => [...a]).slice(2), [
    ['init', '1114141651676309'],
    ['trackSingle', '1114141651676309', 'PageView'],
    ['trackSingle', '1114141651676309', 'Purchase', { value: 5000, currency: 'INR' }],
    ['trackSingle', '1158226827130720', 'Lead'],
  ]);
  // Refreshing thank-you must not fire Lead again for the same session.
  const refreshed = await import('../src/metaPixel.js?workshop-reload');
  window = {};
  refreshed.trackPage('thanks');
  assert.deepEqual(window.fbq.queue.map(a => [...a]), [
    ['init', '1114141651676309'],
    ['trackSingle', '1114141651676309', 'PageView'],
  ]);
});
