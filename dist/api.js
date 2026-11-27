export class ApiError extends Error {
    status;
    kind;
    constructor(kind, status, message) {
        super(message);
        this.name = 'ApiError';
        this.kind = kind;
        this.status = status;
    }
}
/** True for an aborted request, whatever the transport threw. */
export function isAbort(e) {
    return typeof e === 'object' && e !== null && e.name === 'AbortError';
}
function abortError() {
    if (typeof DOMException === 'function')
        return new DOMException('The operation was aborted.', 'AbortError');
    const e = new Error('The operation was aborted.');
    e.name = 'AbortError';
    return e;
}
export function buildUrl(apiBase, path, params = {}) {
    const base = apiBase.replace(/\/+$/, '');
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== '')
            qs.set(k, v); // URLSearchParams percent-encodes, incl. Arabic
    }
    const q = qs.toString();
    return `${base}/${path}${q ? `?${q}` : ''}`;
}
const CACHE_MAX = 64;
export function createApi(cfg) {
    const cache = new Map();
    let unauthorizedFired = false;
    const remember = (url, body) => {
        cache.delete(url);
        cache.set(url, body);
        if (cache.size > CACHE_MAX)
            cache.delete(cache.keys().next().value);
    };
    async function getJson(url, signal, opts = {}) {
        if (opts.cached && cache.has(url)) {
            const hit = cache.get(url);
            await Promise.resolve();
            if (signal?.aborted)
                throw abortError();
            return hit;
        }
        const headers = { Accept: 'application/json' };
        const token = cfg.token?.();
        if (token)
            headers.Authorization = `Bearer ${token}`;
        const doFetch = cfg.fetch ?? ((u, init) => globalThis.fetch(u, init));
        let res;
        try {
            res = await doFetch(url, {
                method: 'GET',
                headers,
                credentials: cfg.credentials ?? 'same-origin',
                cache: 'no-store',
                signal,
            });
        }
        catch (err) {
            if (isAbort(err) || signal?.aborted)
                throw abortError();
            throw new ApiError('network', 0, 'Could not reach the server.');
        }
        if (res.status === 401 && opts.authRedirect !== false) {
            if (!unauthorizedFired) {
                unauthorizedFired = true;
                try {
                    cfg.onUnauthorized?.();
                }
                catch {
                    /* the host's handler must not break the finder */
                }
            }
            throw new ApiError('http', 401, 'Unauthorized.');
        }
        if (!res.ok) {
            let msg = `HTTP ${res.status}`;
            try {
                const body = (await res.json());
                if (body && typeof body.error === 'string' && body.error)
                    msg = body.error;
            }
            catch {
                /* non-JSON error body: keep the status text */
            }
            throw new ApiError('http', res.status, msg);
        }
        let body;
        try {
            body = (await res.json());
        }
        catch {
            if (signal?.aborted)
                throw abortError();
            throw new ApiError('parse', res.status, 'The server returned an unreadable response.');
        }
        if (opts.authRedirect !== false)
            unauthorizedFired = false;
        remember(url, body);
        return body;
    }
    const url = (path, params) => buildUrl(cfg.apiBase, path, params);
    const list = (r) => (Array.isArray(r?.data) ? r.data : []);
    const route = (company, terminal, drop_off) => ({ company, terminal, drop_off });
    return {
        apiBase: cfg.apiBase,
        url,
        getHealth: (signal, opts) => getJson(url('health'), signal, opts),
        getSession: (signal, opts) => getJson(url('auth/session'), signal, { ...opts, authRedirect: false }),
        getCompanies: async (signal, opts) => list(await getJson(url('companies'), signal, opts)),
        getTerminals: async (company, signal, opts) => list(await getJson(url('terminals', { company }), signal, opts)),
        getDropOffs: async (company, terminal, signal, opts) => {
            const r = await getJson(url('drop-offs', { company, terminal, include_unmapped: '1' }), signal, opts);
            return { data: list(r), fees_withheld: r?.fees_withheld === true };
        },
        getQuote: (company, terminal, dropOff, signal, opts) => getJson(url('quote', route(company, terminal, dropOff)), signal, opts),
        getDriven: (company, terminal, dropOff, signal, opts) => getJson(url('driven', route(company, terminal, dropOff)), signal, opts),
        getRoutes: (company, terminal, dropOff, signal, opts) => getJson(url('routes', route(company, terminal, dropOff)), signal, opts),
    };
}
