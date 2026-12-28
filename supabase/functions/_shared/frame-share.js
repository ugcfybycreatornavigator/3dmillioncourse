// A share is a viewer URL, never a file ID or a direct video stream.
export function shareUrl(input) {
  if (typeof input !== 'string') return null;
  const value = input.trim();
  if (value.length < 18 || value.length > 2048 || /[\s\\]/.test(value)) return null;
  let u;
  try {
    u = new URL(value);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  const short = u.hostname === 'f.io' && /^\/[\w-]+\/?$/.test(u.pathname);
  const full =
    ['next.frame.io', 'app.frame.io', 'frame.io'].includes(u.hostname) &&
    /^\/(?:share|review)s?\/[\w-]+(?:\/view\/[\w-]+)?\/?$/.test(u.pathname);
  return short || full ? u.href : megaEmbed(value);
}

// Keep the key and playback flags in the fragment. Never render pasted HTML.
export function megaEmbed(input) {
  if (typeof input !== 'string' || input.length > 4096) return null;
  const value = input.trim().replace(/\\([<:>])/g, '$1');
  const frame = /^<iframe\s+([^<>]*)>\s*<\/iframe>$/i.exec(value);
  const src = frame ? /(?:^|\s)src\s*=\s*(["'])([^"']+)\1/i.exec(frame[1])?.[2] : value;
  return src && /^https:\/\/mega\.nz\/embed\/[\w-]{8}#[\w-]{43}(?:![\da-zA-Z]+)?$/.test(src)
    ? src
    : null;
}
