// Server-only ManyReach API V2 client.
// Official Swagger V2 spec: https://app.manyreach.com/swagger/docs/V2
// Base URL: https://api.manyreach.com/api/v2
// Auth header: X-API-Key: <MANYREACH_API_KEY>

const MANYREACH_BASE_URL = 'https://api.manyreach.com/api/v2';
const REQUEST_TIMEOUT_MS = 15000;
const MAX_RETRY_AFTER_MS = 10000;

export class ManyReachError extends Error {
  status: number;
  retryAfterMs: number | null;
  constructor(message: string, status = 500, retryAfterMs: number | null = null) {
    super(message);
    this.name = 'ManyReachError';
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

export function getManyReachApiKey(): string {
  const key = Deno.env.get('MANYREACH_API_KEY')?.trim();
  if (!key) {
    throw new ManyReachError('MANYREACH_API_KEY is not configured on the server.', 503);
  }
  return key;
}

export function parseRetryAfterMs(header: string | null): number | null {
  if (!header) return null;
  const trimmed = header.trim();
  if (/^\d+$/.test(trimmed)) {
    return Math.min(MAX_RETRY_AFTER_MS, Math.max(250, Number(trimmed) * 1000));
  }
  const dateMs = Date.parse(trimmed);
  if (!Number.isNaN(dateMs)) {
    return Math.min(MAX_RETRY_AFTER_MS, Math.max(250, dateMs - Date.now()));
  }
  return null;
}

function buildQuery(params?: Record<string, string | number | boolean | undefined | null>): string {
  if (!params) return '';
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      sp.set(k, String(v));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  idempotent?: boolean;
  apiKey?: string;
}

export async function manyreachRequest<T = unknown>(
  path: string,
  opts: RequestOptions = {},
): Promise<T> {
  const apiKey = opts.apiKey || getManyReachApiKey();
  const method = opts.method || 'GET';
  const idempotent = opts.idempotent ?? method === 'GET';
  const maxAttempts = idempotent ? 3 : 2; // Never auto-retry ambiguous POST campaign/start beyond an explicit 429 rate-limit wait
  const url = `${MANYREACH_BASE_URL}${path}${buildQuery(opts.query)}`;

  let lastError: ManyReachError | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(url, {
        method,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers: {
          'X-API-Key': apiKey,
          Accept: 'application/json',
          ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      });

      const rawText = await response.text();
      let parsed: any = null;
      if (rawText) {
        try {
          parsed = JSON.parse(rawText);
        } catch {
          parsed = { message: rawText.slice(0, 300) };
        }
      }

      if (response.status === 429) {
        const retryMs = parseRetryAfterMs(response.headers.get('Retry-After')) ?? 1500;
        lastError = new ManyReachError(
          parsed?.message || 'ManyReach API rate limit reached (429).',
          429,
          retryMs,
        );
        if (attempt < maxAttempts) {
          await sleep(retryMs);
          continue;
        }
        throw lastError;
      }

      if (response.status >= 500 && idempotent && attempt < maxAttempts) {
        lastError = new ManyReachError(
          parsed?.message || `ManyReach server error (${response.status}).`,
          response.status,
        );
        await sleep(attempt * 600);
        continue;
      }

      if (!response.ok) {
        const detail =
          parsed?.message ||
          parsed?.error ||
          parsed?.title ||
          (Array.isArray(parsed?.errors) ? parsed.errors.join(', ') : null) ||
          `ManyReach API error (${response.status})`;
        throw new ManyReachError(String(detail), response.status);
      }

      return parsed as T;
    } catch (err) {
      if (err instanceof ManyReachError) {
        throw err;
      }
      const message = err instanceof Error ? err.message : 'Network error contacting ManyReach';
      lastError = new ManyReachError(message, 502);
      if (idempotent && attempt < maxAttempts) {
        await sleep(attempt * 500);
        continue;
      }
      throw lastError;
    }
  }

  throw lastError || new ManyReachError('ManyReach request failed', 502);
}

export const manyreach = {
  getAccount: () => manyreachRequest<{ id?: number; title?: string; keyType?: string }>('/account'),

  listSenders: (limit = 100) =>
    manyreachRequest<{ items?: any[] }>('/senders', { query: { limit } }),

  sendTestEmail: (senderId: number, payload: { to: string[]; subject: string; body: string }) =>
    manyreachRequest(`/senders/${encodeURIComponent(String(senderId))}/test-emails`, {
      method: 'POST',
      body: payload,
      idempotent: false,
    }),

  listCampaigns: (limit = 100, includeArchived = false) =>
    manyreachRequest<{ items?: any[] }>('/campaigns', {
      query: { 'pageQuery.limit': limit, 'pageQuery.includeArchived': includeArchived },
    }),

  getCampaign: (campaignId: number) =>
    manyreachRequest<any>(`/campaigns/${encodeURIComponent(String(campaignId))}`),

  createCampaign: (payload: Record<string, unknown>) =>
    manyreachRequest<any>('/campaigns', {
      method: 'POST',
      body: payload,
      idempotent: false,
    }),

  updateCampaign: (campaignId: number, payload: Record<string, unknown>) =>
    manyreachRequest<any>(`/campaigns/${encodeURIComponent(String(campaignId))}`, {
      method: 'PATCH',
      body: payload,
      idempotent: false,
    }),

  startCampaign: (campaignId: number) =>
    manyreachRequest<any>(`/campaigns/${encodeURIComponent(String(campaignId))}/start`, {
      method: 'POST',
      idempotent: false,
    }),

  pauseCampaign: (campaignId: number) =>
    manyreachRequest<any>(`/campaigns/${encodeURIComponent(String(campaignId))}/pause`, {
      method: 'POST',
      idempotent: false,
    }),

  getCampaignStats: (
    campaignId: number,
    query?: { dateStart?: string; dateEnd?: string; refresh?: boolean },
  ) =>
    manyreachRequest<any>(`/campaigns/${encodeURIComponent(String(campaignId))}/stats`, {
      query,
    }),

  getCampaignProspects: (campaignId: number, limit = 100, page = 1) =>
    manyreachRequest<{ items?: any[] }>(
      `/campaigns/${encodeURIComponent(String(campaignId))}/prospects`,
      { query: { limit, page } },
    ),

  listLists: (limit = 100) => manyreachRequest<{ items?: any[] }>('/lists', { query: { limit } }),

  createList: (payload: { title: string; description?: string; folderId?: number }) =>
    manyreachRequest<any>('/lists', {
      method: 'POST',
      body: payload,
      idempotent: false,
    }),

  listProspects: (limit = 100, search?: string) =>
    manyreachRequest<{ items?: any[] }>('/prospects', { query: { limit, search } }),

  addProspect: (payload: Record<string, unknown>) =>
    manyreachRequest<any>('/prospects', {
      method: 'POST',
      body: payload,
      idempotent: false,
    }),

  bulkAddProspects: (
    prospects: Record<string, unknown>[],
    query?: {
      listId?: number;
      campaignId?: number;
      addOnlyIfNew?: boolean;
      notInOtherCampaign?: boolean;
    },
  ) =>
    manyreachRequest<any>('/prospects/bulk', {
      method: 'POST',
      body: { prospects },
      query,
      idempotent: false,
    }),

  blacklistEmails: (emails: string[]) =>
    manyreachRequest<any>('/blacklist/emails', {
      method: 'POST',
      body: { emails },
      idempotent: false,
    }),
};
