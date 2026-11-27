/**
 * Supplementary route map (Leaflet, OpenStreetMap raster tiles by default).
 *
 * - Leaflet is imported lazily on the first mount, so a host that never gets
 *   a mappable result never loads it. It is a peer dependency.
 * - One map per finder, created on first use and reused; its container
 *   element is moved into the route section of whichever result is current.
 * - Markers are L.divIcon with inline markup — no image assets to mis-resolve
 *   under a non-root base. Their colours come from the finder's CSS tokens.
 * - Basemap: OSM standard tiles (keyless; labels Egypt in Arabic). Dark theme
 *   is a CSS filter on the tile pane only (see style.css), driven by the
 *   finder root's `data-theme`, so no JS is needed to follow the theme.
 * - The container is forced `dir="ltr"`: a map is geographic, not textual, and
 *   mirroring Leaflet's controls helps nobody.
 * - Tiles are the only external runtime dependency. Tile failures are
 *   reported inside the map frame and never throw.
 */
import type { Locale } from './locale.js';
import { type Divergence } from './route-diff.js';
import type { RoadStretch } from './types.js';
export interface MapPin {
    name: string;
    lat: number;
    lng: number;
}
export interface MapBasisPin extends MapPin {
    index: number;
    method: string;
    /** What this pin is: the neighbouring drop-off, the other terminal, ... */
    role: string;
    distance_km: number | null;
    fee: number | null;
}
export interface MapSpec {
    kind: 'exact' | 'estimated' | 'unknown';
    terminal: MapPin | null;
    dropOff: MapPin | null;
    straightLineKm: number | null;
    basis: MapBasisPin[];
}
export declare const OSM_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export declare const OSM_ATTRIBUTION = "&copy; <a href=\"https://www.openstreetmap.org/copyright\">OpenStreetMap</a> contributors";
export type RouteKey = 'best' | 'truck';
export interface RouteLine {
    km: number;
    minutes: number;
    /** polyline5, on the road network. */
    geometry: string;
    /** Major roads in driving order, ranges into `geometry`; null when unknown. */
    roads: RoadStretch[] | null;
}
export interface RouteDraw {
    best: RouteLine | null;
    truck: RouteLine | null;
    selected: RouteKey;
    /** Fit the view to both routes and the pins (first draw only). */
    fit: boolean;
    /** A road marker was pointed at (its stretch index) or left (null). */
    onRoad?: (index: number | null) => void;
}
export interface RouteDrawn {
    /** Where the selected route leaves the other one, in driving order. */
    divergences: Divergence[];
}
export declare function routeName(key: RouteKey, loc: Locale): string;
export interface RouteMapOptions {
    /** Raster tile URL template. Default: OpenStreetMap standard tiles. */
    tileUrl?: string;
    /** Attribution HTML for those tiles. Default: the OpenStreetMap credit. */
    tileAttribution?: string;
    /** The finder's current language (read on every draw, so setLang applies at the next one). */
    locale: () => Locale;
}
/**
 * One finder's map. Created lazily on the first mappable answer and reused;
 * destroy() removes the Leaflet map.
 */
export declare class RouteMap {
    private inst;
    private destroyed;
    private readonly opts;
    constructor(opts: RouteMapOptions);
    private create;
    /**
     * Mount the map into `slot`, plotting `spec`. Resolves when drawn. Rejects only
     * if Leaflet itself cannot be loaded; the caller decides how to degrade.
     * If `slot` leaves the document while Leaflet loads (user changed selection),
     * nothing is drawn.
     */
    mount(slot: HTMLElement, spec: MapSpec): Promise<void>;
    /**
     * Draw the selected road route bold with its label, the other one faint and
     * dashed beside it, letter the stretches where the selected one leaves the
     * other, and number the places where it joins each of its major roads (the
     * road list's numbers). Returns null when no map is mounted (the caller
     * shows the notes anyway).
     */
    drawRoutes(d: RouteDraw): RouteDrawn | null;
    /**
     * Halo the selected route's stretch `index` (null clears it) and lift its
     * marker. The halo goes under the route line, so the line stays crisp.
     */
    focusStretch(index: number | null): void;
    /** Zoom to the selected route's stretch `index`, or back to the whole route (null). */
    zoomToStretch(index: number | null): void;
    destroy(): void;
}
/** The letter on the i-th different-road badge: A, B, C (أ، ب، ج in Arabic). */
export declare function diffLetter(i: number, loc: Locale): string;
