// A share is a viewer URL, never a file ID or a direct video stream.
export function shareUrl(input) {
  if (typeof input !== 'string') return null;
  const value = input.trim();
  if (value.length < 18 || value.length > 2048 || /[\s\\]/.test(value)) return null;
  let u;
  try { u = new URL(value); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  const short = u.hostname === 'f.io' && /^\/[\w-]+\/?$/.test(u.pathname);
  const full = ['next.frame.io','app.frame.io','frame.io'].includes(u.hostname)
    && /^\/(?:share|review)s?\/[\w-]+(?:\/view\/[\w-]+)?\/?$/.test(u.pathname);
  return short || full ? u.href : null;
}
