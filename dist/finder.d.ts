/**
 * The route fee lookup, mountable anywhere.
 *
 * Display-only. Company → Terminal → Drop-off cascade (searchable comboboxes),
 * then one quote. All data is fetched at runtime from the falcon-fees API.
 *
 * A quote fills two places: the route section directly under the pickers
 * (the map, the two road routes, their major roads) and the fee card below
 * it. Once both are up, two more calls fill in the card's "Driven by our
 * trucks" row and the route section's two routes (Valhalla's truck route and
 * our trucks' best trip), so nothing waits on the trip audit.
 *
 * Concurrency: each stage owns an AbortController. Starting a stage aborts that
 * stage and everything downstream, so a stale response can never overwrite a
 * fresher selection. Every `await` is followed by a `signal.aborted` check too.
 *
 * Restoring a selection (the URL with `syncUrl`, `initial`, or a language
 * switch): the wanted values go into `pending`, are consumed stage by stage as
 * the cascade confirms each value exists, and are dropped the moment the user
 * touches a picker.
 *
 * Language: `setLang` rebuilds the markup in the other language and replays
 * the cascade from the API client's cache of the answers already shown, so
 * the same route comes back without going to the network.
 *
 * Everything lives inside one root element in the host: no global ids (each
 * finder prefixes its own), no reads from <html>, and the document title is
 * only touched when asked.
 */
import { type FetchLike } from './api.js';
import { type Lang, type MessageOverrides } from './i18n.js';
export type Theme = 'light' | 'dark';
export interface FeeFinderSelection {
    company: string;
    terminal: string;
    dropOff: string;
}
export interface FeeFinderOptions {
    /**
     * The falcon-fees API root, e.g. "/public/distance-fetcher/api" (same
     * origin) or "https://host/public/distance-fetcher/api". A trailing slash is
     * tolerated.
     */
    apiBase: string;
    /** Custom transport (e.g. the Tauri HTTP plugin). Default: the global fetch. */
    fetch?: FetchLike;
    /**
     * Sends `Authorization: Bearer <token>` (a FalconGo JWT) on every call.
     * Called per request, so a refreshed token is picked up. Return null or ''
     * to send none and rely on the session cookie.
     */
    token?: () => string | null | undefined;
    /** fetch `credentials`. Default 'same-origin'. */
    credentials?: RequestCredentials;
    /** Default 'ar'. */
    lang?: Lang;
    /** Default 'light'. */
    theme?: Theme;
    /** Raster tile URL template. Default: OpenStreetMap standard tiles. */
    tileUrl?: string;
    /** Attribution HTML for `tileUrl`. Default: the OpenStreetMap credit. */
    tileAttribution?: string;
    /**
     * A data call answered 401 (session or token expired). The standalone page
     * redirects to its login page; an embedded app decides. Called once, then
     * again only after a later call has succeeded.
     */
    onUnauthorized?: () => void;
    /** Mirror the choice in the page URL (?company=…&terminal=…&drop_off=…) and restore it on mount. Default false. */
    syncUrl?: boolean;
    /** A route to restore on mount (ignored for any field the URL sets when syncUrl is on). */
    initial?: Partial<FeeFinderSelection>;
    /**
     * The chosen company / terminal / drop-off changed: called on every user
     * change, and once when a restore (`initial`, the URL, a language switch)
     * settles somewhere other than what was asked. Not called for the steps of
     * a restore. Read `initial` once at mount; don't remount on every change.
     */
    onChange?: (selection: FeeFinderSelection) => void;
    /**
     * The signed-in user may not see fees: every fee renders as withheld, even
     * if an answer carries one. Usually not needed: with a `token` (or
     * `session`) the finder asks GET /auth/session, whose `fees: false` does
     * the same.
     */
    feesWithheld?: boolean;
    /** Footer line with the service's health (GET /health). Default false. */
    healthCheck?: boolean;
    /** Footer "Signed in as … · Sign out" line (GET /auth/session, POST /auth/logout). Default false. */
    session?: boolean;
    /** Set document.title to the lookup's title (and keep it in the current language). Default false. */
    documentTitle?: boolean;
    /** The "Fee / band is not a price" note under the card. Default true. */
    feeNote?: boolean;
    /**
     * 'fill' (default): the finder fills its container and lays itself out by
     * the container's width. 'page': the finder is the standalone page's
     * reading column, and the route section breaks out of it to the viewport
     * width on wide screens.
     */
    layout?: 'fill' | 'page';
    /** Prefix for the ids inside the finder (default: a unique "aff<n>"). The result section is `${idPrefix}-result`. */
    idPrefix?: string;
    /** Per-language string overrides, e.g. `{ ar: { 'note.fee.body': '…' } }`. */
    strings?: MessageOverrides;
}
export interface FeeFinder {
    /** Abort everything in flight, remove the map and listeners, and empty the element. */
    destroy(): void;
    /** Re-render in another language, keeping the chosen route. */
    setLang(lang: Lang): void;
    setTheme(theme: Theme): void;
}
/**
 * Mount the lookup into `el` (its previous content is replaced). Returns
 * handles to change language or theme, and to tear it down.
 */
export declare function mountFeeFinder(el: HTMLElement, options: FeeFinderOptions): FeeFinder;
