/**
 * Types for the falcon-fees JSON API.
 *
 * Mirrors falcon-fees' API.md (the service is private; the README of this
 * package lists the endpoints). Field names are the contract's field names;
 * do not rename or add fields here without changing the service first.
 * Nulls are normal everywhere the contract says they may appear.
 *
 * One optional field is read here ahead of the service: `fees_withheld` on
 * the drop-off list and the quote (see `FeesWithheld`). Absent means false.
 */
/**
 * The server withholds fees from some callers and sends `fee: null` for them:
 * a FalconGo user below permission 3 (it says so once, as `fees: false` on
 * GET /auth/session) or a company whose fee column is not a band (it does not
 * say so). If an answer ever carries `fees_withheld: true`, the UI shows that
 * answer's fees as withheld instead of "not recorded", and never prints a fee
 * from it even if one slipped through. Not sent by the service today.
 */
export interface FeesWithheld {
    fees_withheld?: boolean;
}
export interface Company {
    company: string;
    terminals: number;
    drop_offs: number;
    mappings: number;
}
export interface Terminal {
    name: string;
    mapped_drop_offs: number;
    lat: number | null;
    lng: number | null;
    pinned: boolean;
}
export interface DropOff {
    name: string;
    mapped: boolean;
    distance_km: number | null;
    fee: number | null;
    osrm_distance_km: number | null;
    osrm_duration_min: number | null;
    lat: number | null;
    lng: number | null;
    pinned: boolean;
}
export interface Coords {
    lat: number;
    lng: number;
}
export type Confidence = 'high' | 'medium' | 'low';
export type EstimateMethod = 'nearby_drop_off' | 'same_drop_off_other_terminal' | 'company_distance_ratio' | 'similar_name';
export interface BasisReference {
    company: string;
    terminal: string;
    drop_off: string;
    distance_km: number | null;
    fee: number | null;
    /** Pin of the location that makes this entry evidence (neighbouring drop-off,
     *  or the other terminal). null when unpinned; always null for company_distance_ratio. */
    lat: number | null;
    lng: number | null;
}
export interface BasisEntry {
    method: EstimateMethod | string;
    confidence: Confidence | string;
    distance_km: number | null;
    fee: number | null;
    detail: string;
    reference: BasisReference | null;
}
export interface Estimate {
    distance_km: number | null;
    fee: number | null;
    confidence: Confidence | string;
    method: EstimateMethod | string;
    explanation: string;
    fee_from_distance_band: number | null;
}
interface QuoteCommon extends FeesWithheld {
    company: string;
    terminal: string;
    drop_off: string;
    straight_line_km: number | null;
    terminal_coords: Coords | null;
    drop_off_coords: Coords | null;
}
export interface QuoteExact extends QuoteCommon {
    result: 'exact';
    distance_km: number | null;
    fee: number | null;
    osrm_distance_km: number | null;
    osrm_duration_min: number | null;
}
export interface QuoteEstimated extends QuoteCommon {
    result: 'estimated';
    estimate: Estimate;
    basis: BasisEntry[];
}
export interface QuoteUnknown extends QuoteCommon {
    result: 'unknown';
    reason: string;
    basis: BasisEntry[];
}
export type Quote = QuoteExact | QuoteEstimated | QuoteUnknown;
/** `GET /api/driven` — how far our trucks actually drove the route. */
export type DrivenStatus = 'ok' | 'no_trips' | 'unavailable';
export type DrivenVerdict = 'agrees' | 'longer' | 'shorter' | 'too_few' | 'no_recorded';
export interface Driven {
    status: DrivenStatus | string;
    trips: number | null;
    /** The middle trip. */
    typical_km: number | null;
    /** "Most trips": 10th–90th percentile. */
    low_km: number | null;
    high_km: number | null;
    road_matched: number | null;
    /** YYYY-MM-DD local trip days. */
    first_day: string | null;
    latest_day: string | null;
    recorded_km: number | null;
    /** typical − recorded. */
    difference_km: number | null;
    difference_pct: number | null;
    /** null unless status is 'ok'. */
    verdict: DrivenVerdict | string | null;
}
/** One stretch of a route's major-road list, in driving order. */
export interface RoadStretch {
    /** OSM name as mapped (Arabic). null: an unnamed road, or local streets. */
    name: string | null;
    /** The same road's OSM name:en; shown in the English UI, Arabic otherwise. */
    name_en?: string | null;
    /** Road number ("11", "244"), or null. */
    ref: string | null;
    /** motorway, trunk, primary, secondary, tertiary, unclassified, residential, service_other. */
    road_class: string;
    km: number;
    /** First and last vertex of the route's geometry on this stretch. */
    from_index: number;
    to_index: number;
}
/** A road the two routes drive very different amounts of. */
export interface RoadShare {
    /** null: a numbered road whose sections carry several names. */
    name: string | null;
    name_en?: string | null;
    ref: string | null;
    best_km: number;
    truck_km: number;
}
export interface RoadDifference {
    /** Roads our trucks drive much more of than the truck route, most extra km first. */
    best_more: RoadShare[];
    truck_more: RoadShare[];
}
/** GET /api/routes: the map's two road routes. */
export interface MapRoutes {
    status: 'ok' | 'unavailable' | string;
    /** Valhalla's truck route between the pins, legal at any hour. */
    truck_route: {
        distance_km: number;
        duration_min: number;
        geometry: string;
        roads: RoadStretch[] | null;
    } | null;
    /** The shortest real drive our trucks made, map-matched by Valhalla. */
    best_trip: {
        km: number;
        drive_min: number;
        day: string;
        geometry: string;
        roads: RoadStretch[] | null;
    } | null;
    trips_considered: number | null;
    /** Readings too short to be real (GPS gaps), not shown as the best. */
    set_aside: number | null;
    /** best − truck. */
    difference_km: number | null;
    difference_pct: number | null;
    /** Road by road; null unless both routes have a road list. */
    road_difference: RoadDifference | null;
}
export interface ListResponse<T> {
    data: T[];
}
/** `GET /drop-offs`. */
export interface DropOffList extends ListResponse<DropOff>, FeesWithheld {
}
export interface Health {
    status: 'ok' | 'degraded' | string;
    database: 'ok' | 'unreachable' | string;
    mappings?: number;
}
export interface Session {
    username: string;
    /** false: this caller (a FalconGo user below permission 3) gets every fee as null. */
    fees?: boolean;
}
export interface ApiErrorBody {
    error: string;
}
export {};
