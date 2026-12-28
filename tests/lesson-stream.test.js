import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

async function fixture() {
  const listeners = {};
  const plain = Uint8Array.from({ length: 4097 }, (_, i) => i % 251);
  const key = await crypto.subtle.generateKey({ name: 'AES-CTR', length: 128 }, false, [
    'encrypt',
    'decrypt',
  ]);
  const nonce = crypto.getRandomValues(new Uint8Array(8));
  const counter = new Uint8Array(16);
  counter.set(nonce);
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-CTR', counter, length: 64 },
    key,
    plain,
  );
  const self = {
    location: { origin: 'https://example.test' },
    addEventListener(name, callback) {
      listeners[name] = callback;
    },
    clients: {
      get: async () => ({
        postMessage(_, ports) {
          ports[0].postMessage({ url: 'https://media.test', key, nonce, size: plain.length });
        },
      }),
    },
  };
  const fetch = async (url) => {
    const [start, end] = new URL(url).pathname.slice(1).split('-').map(Number);
    return new Response(encrypted.slice(start, end + 1));
  };
  runInNewContext(readFileSync(new URL('../public/lesson-stream.js', import.meta.url), 'utf8'), {
    self,
    crypto,
    fetch,
    URL,
    Response,
    MessageChannel,
    AbortController,
    AbortSignal,
    ReadableStream,
    setTimeout,
    clearTimeout,
  });
  function request(range, path = '/lesson-stream/' + crypto.randomUUID() + '.mp4') {
    let result;
    listeners.fetch({
      request: new Request(self.location.origin + path, { headers: range ? { range } : {} }),
      respondWith(promise) {
        result = promise;
      },
    });
    return result;
  }
  return { plain, request };
}

test('native lesson player supports unaligned seeks, tail probes and full reads', async () => {
  const { plain, request } = await fixture();
  for (const [range, start, end] of [
    ['bytes=0-1', 0, 1],
    ['bytes=33-777', 33, 777],
    ['bytes=-125', 3972, 4096],
    ['bytes=4090-', 4090, 4096],
    [null, 0, 4096],
  ]) {
    const response = await request(range);
    assert.equal(response.status, range ? 206 : 200);
    if (range) assert.equal(response.headers.get('Content-Range'), `bytes ${start}-${end}/4097`);
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), plain.slice(start, end + 1));
  }
});

test('invalid ranges are rejected and normal application routes are untouched', async () => {
  const { request } = await fixture();
  assert.equal((await request('bytes=5000-')).status, 416);
  assert.equal((await request('bytes=77-1')).status, 416);
  assert.equal(request(null, '/app/learn/abc'), undefined);
});
