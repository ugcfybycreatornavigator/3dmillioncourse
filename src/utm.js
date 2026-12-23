export const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_adset",
  "utm_content",
  "utm_term",
];

export const META_UTM_PARAMS =
  "utm_source=facebook&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_adset={{adset.name}}&utm_content={{ad.name}}&utm_term={{placement}}";

const STORAGE_KEY = "cf-utm-v1";

function readStored() {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function captureUtmParams(
  search = typeof window !== "undefined" ? window.location.search : "",
) {
  const stored = readStored();
  if (!search) return stored;
  const params = new URLSearchParams(search);
  let changed = false;
  for (const key of UTM_KEYS) {
    const val = params.get(key)?.trim();
    if (val) {
      stored[key] = val.slice(0, 200);
      changed = true;
    }
  }
  if (changed) {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // Ignore storage restrictions
    }
  }
  return stored;
}

export function getUtmParams() {
  return captureUtmParams();
}

export function appendUtmParams(url, utm = getUtmParams()) {
  try {
    const target = new URL(url);
    for (const key of UTM_KEYS) {
      const val = utm[key];
      if (val && !target.searchParams.has(key)) {
        target.searchParams.set(key, val);
      }
    }
    return target.toString();
  } catch {
    return url;
  }
}
