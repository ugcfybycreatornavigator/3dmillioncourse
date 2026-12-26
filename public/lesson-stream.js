// Only intercept transient playback URLs. Never cache media or keys.
self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);

const sessions = new Map();
const warmCache = new Map();
const WARM_TTL_MS = 2 * 60 * 1000;
const HEAD_BYTES = 1024 * 1024;
const TAIL_BYTES = 512 * 1024;

function fetchRange(url, first, last, signal) {
  return fetch(url + "/" + first + "-" + last, {
    signal,
    referrerPolicy: "no-referrer",
    cache: "no-store",
  })
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .catch(() => null);
}

function getTailStart(size) {
  return Math.max(0, Math.floor((size - TAIL_BYTES) / 16) * 16);
}

function ensureWarm(session) {
  if (!session?.url || !session?.size) return null;
  const existing = warmCache.get(session.url);
  if (existing && Date.now() - existing.at < WARM_TTL_MS) return existing;

  const { url, size } = session;
  const headEnd = Math.min(size - 1, HEAD_BYTES - 1);
  const tailStart = getTailStart(size);

  const head = fetchRange(url, 0, headEnd, AbortSignal.timeout(10000));
  const tail =
    size > 4 * 1024 * 1024
      ? fetchRange(url, tailStart, size - 1, AbortSignal.timeout(10000))
      : Promise.resolve(null);

  const entry = { head, headEnd, tail, tailStart, size, at: Date.now() };
  warmCache.set(url, entry);
  for (const [k, v] of warmCache) {
    if (Date.now() - v.at >= WARM_TTL_MS) warmCache.delete(k);
  }
  if (warmCache.size > 4) {
    const oldest = warmCache.keys().next().value;
    if (oldest) warmCache.delete(oldest);
  }
  return entry;
}

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;
  if (data.type === "lesson-register" && data.path && data.session) {
    sessions.set(data.path, { session: data.session, at: Date.now() });
    if (sessions.size > 16) {
      const oldest = sessions.keys().next().value;
      if (oldest) sessions.delete(oldest);
    }
    ensureWarm({ url: data.session.url, size: data.session.size });
  } else if (data.type === "lesson-warm" && data.session) {
    ensureWarm({ url: data.session.url, size: data.session.size });
  } else if (data.type === "lesson-clear") {
    sessions.clear();
    warmCache.clear();
  }
});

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
  const registered = sessions.get(path);
  if (registered && Date.now() - registered.at < 15 * 60 * 1000) {
    return registered.session;
  }
  sessions.delete(path);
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

async function streamVideo(event, path) {
  const activeSession = await session(event, path);
  const { url, size, key, nonce } = activeSession;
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

  const warm = ensureWarm(activeSession);

  async function read(first, last) {
    const aligned = first - (first % 16);
    const counter = new Uint8Array(16);
    counter.set(nonce);
    new DataView(counter.buffer).setBigUint64(8, BigInt(aligned / 16));
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        let bytes = null;
        if (warm && !attempt) {
          if (last <= warm.headEnd) {
            const headBuf = await warm.head;
            if (headBuf?.byteLength === warm.headEnd + 1) {
              bytes = headBuf.slice(aligned, last + 1);
            }
          } else if (aligned >= warm.tailStart) {
            const tailBuf = await warm.tail;
            if (tailBuf?.byteLength === warm.size - warm.tailStart) {
              bytes = tailBuf.slice(
                aligned - warm.tailStart,
                last - warm.tailStart + 1,
              );
            }
          }
        }
        if (!bytes) {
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
      while (queue.length < 4 && offset <= end) {
        const last = Math.min(
          end,
          offset + (offset === start ? 128 : 1024) * 1024 - 1,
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
