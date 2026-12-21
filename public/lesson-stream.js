// Only intercept transient playback URLs. Never cache media or keys.
self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    url.origin !== self.location.origin ||
    !/^\/lesson-stream\/[a-f0-9-]{36}\.mp4$/.test(url.pathname)
  )
    return;
  event.respondWith(
    streamVideo(event, url.pathname).catch(() => Response.error()),
  );
});

async function session(event, path) {
  const client = await self.clients.get(event.clientId);
  const { port1, port2 } = new MessageChannel();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      port1.close();
      reject();
    }, 5000);
    port1.onmessage = ({ data }) => {
      clearTimeout(timer);
      port1.close();
      resolve(data);
    };
    client.postMessage({ type: "lesson-stream", path }, [port2]);
  });
}

// MP4 metadata can be at the end of the file. Race the initial probe
// with a small encrypted suffix, scoped to this one playback session.
const tails = new Map();
async function streamVideo(event, path) {
  const { url, size, key, nonce } = await session(event, path);
  const request = event.request;
  const range = request.headers.get("range");
  const match = range?.match(/^bytes=(\d*)-(\d*)$/);
  const start = !match
    ? 0
    : match[1]
      ? Number(match[1])
      : Math.max(0, size - Number(match[2]));
  const end =
    match?.[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (start > end || (range && !match))
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": "bytes */" + size },
    });
  const headers = {
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    "Content-Length": String(end - start + 1),
  };
  if (range)
    headers["Content-Range"] = "bytes " + start + "-" + end + "/" + size;
  const abort = new AbortController();
  request.signal.addEventListener("abort", () => abort.abort(), { once: true });
  const tailStart = Math.max(0, Math.floor((size - 512 * 1024) / 16) * 16);
  if (start === 0 && size > 4 * 1024 * 1024 && end > 1024 && !tails.has(path)) {
    const suffix = fetch(url + "/" + tailStart + "-" + (size - 1), {
      signal: AbortSignal.timeout(8000),
      referrerPolicy: "no-referrer",
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null);
    tails.set(path, suffix);
    setTimeout(() => tails.delete(path), 15000);
  }
  async function read(first, last) {
    const aligned = first - (first % 16);
    const counter = new Uint8Array(16);
    counter.set(nonce);
    new DataView(counter.buffer).setBigUint64(8, BigInt(aligned / 16));
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const suffix =
          aligned >= tailStart && !attempt ? await tails.get(path) : null;
        let bytes;
        if (suffix?.byteLength === size - tailStart) {
          bytes = suffix.slice(aligned - tailStart, last - tailStart + 1);
        } else {
          const response = await fetch(url + "/" + aligned + "-" + last, {
            signal: AbortSignal.any([abort.signal, AbortSignal.timeout(15000)]),
            referrerPolicy: "no-referrer",
            cache: "no-store",
          });
          if (!response.ok) throw Error("Media unavailable");
          bytes = await response.arrayBuffer();
        }
        if (bytes.byteLength !== last - aligned + 1)
          throw Error("Incomplete media");
        const plain = await crypto.subtle.decrypt(
          { name: "AES-CTR", counter, length: 64 },
          key,
          bytes,
        );
        return new Uint8Array(plain, first - aligned);
      } catch (error) {
        if (attempt || abort.signal.aborted) throw error;
      }
    }
  }
  let offset = start;
  const queue = [];
  const body = new ReadableStream({
    async pull(controller) {
      while (queue.length < 5 && offset <= end) {
        const last = Math.min(
          end,
          offset + (offset === start ? 256 : 2048) * 1024 - 1,
        );
        queue.push(read(offset, last).catch((error) => ({ error })));
        offset = last + 1;
      }
      const chunk = await queue.shift();
      if (chunk.error) {
        abort.abort();
        throw chunk.error;
      }
      controller.enqueue(chunk);
      if (!queue.length) controller.close();
    },
    cancel() {
      abort.abort();
    },
  });
  return new Response(body, { status: range ? 206 : 200, headers });
}
