import { describe, expect, it, vi } from 'vitest';
import { ApiError, buildUrl, createApi, isAbort } from './api.js';

const ok = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));

describe('buildUrl', () => {
  it('joins the base and path, tolerating a trailing slash', () => {
    expect(buildUrl('/public/distance-fetcher/api', 'companies')).toBe('/public/distance-fetcher/api/companies');
    expect(buildUrl('/public/distance-fetcher/api/', 'companies')).toBe('/public/distance-fetcher/api/companies');
    expect(buildUrl('https://fees.example.test/x/api//', 'health')).toBe('https://fees.example.test/x/api/health');
  });

  it('encodes parameters (Arabic included) and drops empty ones', () => {
    const u = buildUrl('/api', 'quote', { company: 'شركة الواحة', terminal: 'A & B', drop_off: '', x: undefined });
    expect(u.startsWith('/api/quote?company=')).toBe(true);
    const p = new URL(u, 'http://x').searchParams;
    expect(p.get('company')).toBe('شركة الواحة');
    expect(p.get('terminal')).toBe('A & B');
    expect(p.has('drop_off')).toBe(false);
    expect(p.has('x')).toBe(false);
  });
});

describe('createApi', () => {
  it('sends Accept, no-store, same-origin credentials, and the bearer token', async () => {
    const fetch = vi.fn((_u: string, _i: RequestInit) => ok({ data: [] }));
    const api = createApi({ apiBase: '/api', fetch, token: () => 'abc' });
    await api.getCompanies();
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('/api/companies');
    expect(init.method).toBe('GET');
    expect(init.cache).toBe('no-store');
    expect(init.credentials).toBe('same-origin');
    expect(init.headers).toEqual({ Accept: 'application/json', Authorization: 'Bearer abc' });
  });

  it('sends no Authorization without a token, and honours credentials', async () => {
    const fetch = vi.fn((_u: string, _i: RequestInit) => ok({ data: [] }));
    const api = createApi({ apiBase: '/api', fetch, token: () => '', credentials: 'include' });
    await api.getCompanies();
    expect(fetch.mock.calls[0]![1].headers).toEqual({ Accept: 'application/json' });
    expect(fetch.mock.calls[0]![1].credentials).toBe('include');
  });

  it('asks for unmapped drop-offs and passes the withheld flag through', async () => {
    const fetch = vi.fn((_u: string, _i: RequestInit) => ok({ data: [{ name: 'X' }], fees_withheld: true }));
    const api = createApi({ apiBase: '/api', fetch });
    const r = await api.getDropOffs('C', 'T');
    expect(fetch.mock.calls[0]![0]).toBe('/api/drop-offs?company=C&terminal=T&include_unmapped=1');
    expect(r).toEqual({ data: [{ name: 'X' }], fees_withheld: true });
  });

  it('a list answer that is not a list reads as empty', async () => {
    const api = createApi({ apiBase: '/api', fetch: () => ok({ nope: 1 }) });
    expect(await api.getCompanies()).toEqual([]);
    expect((await api.getDropOffs('C', 'T')).data).toEqual([]);
  });

  it('turns failures into typed errors', async () => {
    const net = createApi({ apiBase: '/api', fetch: () => Promise.reject(new TypeError('Failed to fetch')) });
    await expect(net.getCompanies()).rejects.toMatchObject({ kind: 'network', status: 0 });

    const http = createApi({ apiBase: '/api', fetch: () => ok({ error: 'company is required' }, 400) });
    await expect(http.getTerminals('')).rejects.toMatchObject({ kind: 'http', status: 400, message: 'company is required' });

    const html = createApi({ apiBase: '/api', fetch: () => Promise.resolve(new Response('<h1>bad gateway</h1>', { status: 502 })) });
    await expect(html.getCompanies()).rejects.toMatchObject({ kind: 'http', status: 502, message: 'HTTP 502' });

    const garbled = createApi({ apiBase: '/api', fetch: () => Promise.resolve(new Response('{not json', { status: 200 })) });
    const e = await garbled.getCompanies().catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e).toMatchObject({ kind: 'parse' });
  });

  it('a 401 calls onUnauthorized once until something succeeds again', async () => {
    let status = 401;
    const onUnauthorized = vi.fn();
    const api = createApi({ apiBase: '/api', fetch: () => ok(status === 401 ? { error: 'unauthorized' } : { data: [] }, status), onUnauthorized });
    await expect(api.getCompanies()).rejects.toMatchObject({ status: 401 });
    await expect(api.getTerminals('C')).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    status = 200;
    await api.getCompanies();
    status = 401;
    await expect(api.getCompanies()).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledTimes(2);
  });

  it('the session probe never calls onUnauthorized', async () => {
    const onUnauthorized = vi.fn();
    const api = createApi({ apiBase: '/api', fetch: () => ok({ error: 'unauthorized' }, 401), onUnauthorized });
    await expect(api.getSession()).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('a throwing onUnauthorized does not break the call', async () => {
    const api = createApi({
      apiBase: '/api',
      fetch: () => ok({ error: 'x' }, 401),
      onUnauthorized: () => {
        throw new Error('host bug');
      },
    });
    await expect(api.getCompanies()).rejects.toMatchObject({ status: 401 });
  });

  it('aborts read as AbortError, whatever the transport threw', async () => {
    const c = new AbortController();
    const api = createApi({
      apiBase: '/api',
      // A transport that ignores the signal and fails its own way once aborted.
      fetch: () => new Promise((_r, reject) => setTimeout(() => reject(new Error('cancelled')), 5)),
    });
    const p = api.getCompanies(c.signal);
    c.abort();
    const e = await p.catch((x: unknown) => x);
    expect(isAbort(e)).toBe(true);
  });

  it('answers from the cache only when asked, and only for successes', async () => {
    let n = 0;
    const fetch = vi.fn(() => ok({ data: [{ company: `C${++n}` }] }));
    const api = createApi({ apiBase: '/api', fetch });
    expect((await api.getCompanies())[0]!.company).toBe('C1');
    expect((await api.getCompanies(undefined, { cached: true }))[0]!.company).toBe('C1');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect((await api.getCompanies())[0]!.company).toBe('C2');
    // No cached answer for another URL: it goes to the network.
    await api.getTerminals('C', undefined, { cached: true });
    expect(fetch).toHaveBeenCalledTimes(3);
  });
});
