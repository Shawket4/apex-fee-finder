import type {
  ApiErrorBody,
  Company,
  DropOffList,
  Driven,
  Health,
  ListResponse,
  MapRoutes,
  Quote,
  Session,
  Terminal,
} from './types.js';

/** The fetch the finder calls. `window.fetch` by default; the Tauri app passes its own. */
export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export interface ApiConfig {
  /**
   * Where the falcon-fees API lives, without a trailing slash (one is
   * tolerated): `/public/distance-fetcher/api` same-origin, or an absolute URL.
   */
  apiBase: string;
  fetch?: FetchLike;
  /** Bearer token for each request (a FalconGo JWT). Called per request; null/'' sends none. */
  token?: () => string | null | undefined;
  /** `fetch`'s `credentials`. Default 'same-origin', so the page's session cookie rides along. */
  credentials?: RequestCredentials;
  /** A data call answered 401. Called once, then again only after a later call succeeds. */
  onUnauthorized?: () => void;
}

export class ApiError extends Error {
  readonly status: number;
  readonly kind: 'network' | 'http' | 'parse';
  constructor(kind: ApiError['kind'], status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
  }
}

/** True for an aborted request, whatever the transport threw. */
export function isAbort(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { name?: unknown }).name === 'AbortError';
}

function abortError(): Error {
  if (typeof DOMException === 'function') return new DOMException('The operation was aborted.', 'AbortError');
  const e = new Error('The operation was aborted.');
  e.name = 'AbortError';
  return e;
}

export interface CallOpts {
  /** Set false for calls where a 401 is an ordinary answer (the session probe). */
  authRedirect?: boolean;
  /**
   * Answer from the last successful response to the same URL when there is
   * one. Used to re-render in another language without going back to the
   * network; never for a fresh choice.
   */
  cached?: boolean;
}

export type Params = Record<string, string | undefined>;

export function buildUrl(apiBase: string, path: string, params: Params = {}): string {
  const base = apiBase.replace(/\/+$/, '');
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') qs.set(k, v); // URLSearchParams percent-encodes, incl. Arabic
  }
  const q = qs.toString();
  return `${base}/${path}${q ? `?${q}` : ''}`;
}

const CACHE_MAX = 64;

export interface Api {
  readonly apiBase: string;
  url(path: string, params?: Params): string;
  getHealth(signal?: AbortSignal, opts?: CallOpts): Promise<Health>;
  /** Resolves with the signed-in user; rejects (401) when there is no session. Never calls onUnauthorized. */
  getSession(signal?: AbortSignal, opts?: CallOpts): Promise<Session>;
  getCompanies(signal?: AbortSignal, opts?: CallOpts): Promise<Company[]>;
  getTerminals(company: string, signal?: AbortSignal, opts?: CallOpts): Promise<Terminal[]>;
  getDropOffs(company: string, terminal: string, signal?: AbortSignal, opts?: CallOpts): Promise<DropOffList>;
  getQuote(company: string, terminal: string, dropOff: string, signal?: AbortSignal, opts?: CallOpts): Promise<Quote>;
  /** Driven km for the route. Fetched after the quote so the card never waits on it. */
  getDriven(company: string, terminal: string, dropOff: string, signal?: AbortSignal, opts?: CallOpts): Promise<Driven>;
  getRoutes(company: string, terminal: string, dropOff: string, signal?: AbortSignal, opts?: CallOpts): Promise<MapRoutes>;
}

export function createApi(cfg: ApiConfig): Api {
  const cache = new Map<string, unknown>();
  let unauthorizedFired = false;

  const remember = (url: string, body: unknown) => {
    cache.delete(url);
    cache.set(url, body);
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);
  };

  async function getJson<T>(url: string, signal: AbortSignal | undefined, opts: CallOpts = {}): Promise<T> {
    if (opts.cached && cache.has(url)) {
      const hit = cache.get(url) as T;
      await Promise.resolve();
      if (signal?.aborted) throw abortError();
      return hit;
    }

    const headers: Record<string, string> = { Accept: 'application/json' };
    const token = cfg.token?.();
    if (token) headers.Authorization = `Bearer ${token}`;

    const doFetch: FetchLike = cfg.fetch ?? ((u, init) => globalThis.fetch(u, init));
    let res: Response;
    try {
      res = await doFetch(url, {
        method: 'GET',
        headers,
        credentials: cfg.credentials ?? 'same-origin',
        cache: 'no-store',
        signal,
      });
    } catch (err) {
      if (isAbort(err) || signal?.aborted) throw abortError();
      throw new ApiError('network', 0, 'Could not reach the server.');
    }

    if (res.status === 401 && opts.authRedirect !== false) {
      if (!unauthorizedFired) {
        unauthorizedFired = true;
        try {
          cfg.onUnauthorized?.();
        } catch {
          /* the host's handler must not break the finder */
        }
      }
      throw new ApiError('http', 401, 'Unauthorized.');
    }

    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const body = (await res.json()) as Partial<ApiErrorBody>;
        if (body && typeof body.error === 'string' && body.error) msg = body.error;
      } catch {
        /* non-JSON error body: keep the status text */
      }
      throw new ApiError('http', res.status, msg);
    }

    let body: T;
    try {
      body = (await res.json()) as T;
    } catch {
      if (signal?.aborted) throw abortError();
      throw new ApiError('parse', res.status, 'The server returned an unreadable response.');
    }
    if (opts.authRedirect !== false) unauthorizedFired = false;
    remember(url, body);
    return body;
  }

  const url = (path: string, params?: Params) => buildUrl(cfg.apiBase, path, params);
  const list = <T>(r: ListResponse<T> | null | undefined): T[] => (Array.isArray(r?.data) ? r.data : []);
  const route = (company: string, terminal: string, drop_off: string) => ({ company, terminal, drop_off });

  return {
    apiBase: cfg.apiBase,
    url,
    getHealth: (signal, opts) => getJson<Health>(url('health'), signal, opts),
    getSession: (signal, opts) => getJson<Session>(url('auth/session'), signal, { ...opts, authRedirect: false }),
    getCompanies: async (signal, opts) => list(await getJson<ListResponse<Company>>(url('companies'), signal, opts)),
    getTerminals: async (company, signal, opts) =>
      list(await getJson<ListResponse<Terminal>>(url('terminals', { company }), signal, opts)),
    getDropOffs: async (company, terminal, signal, opts) => {
      const r = await getJson<DropOffList>(url('drop-offs', { company, terminal, include_unmapped: '1' }), signal, opts);
      return { data: list(r), fees_withheld: r?.fees_withheld === true };
    },
    getQuote: (company, terminal, dropOff, signal, opts) =>
      getJson<Quote>(url('quote', route(company, terminal, dropOff)), signal, opts),
    getDriven: (company, terminal, dropOff, signal, opts) =>
      getJson<Driven>(url('driven', route(company, terminal, dropOff)), signal, opts),
    getRoutes: (company, terminal, dropOff, signal, opts) =>
      getJson<MapRoutes>(url('routes', route(company, terminal, dropOff)), signal, opts),
  };
}
