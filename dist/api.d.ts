import type { Company, DropOffList, Driven, Health, MapRoutes, Quote, Session, Terminal } from './types.js';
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
export declare class ApiError extends Error {
    readonly status: number;
    readonly kind: 'network' | 'http' | 'parse';
    constructor(kind: ApiError['kind'], status: number, message: string);
}
/** True for an aborted request, whatever the transport threw. */
export declare function isAbort(e: unknown): boolean;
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
export declare function buildUrl(apiBase: string, path: string, params?: Params): string;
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
export declare function createApi(cfg: ApiConfig): Api;
