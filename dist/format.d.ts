/**
 * Display formatting. Every formatter accepts null/undefined/NaN and returns
 * an em dash, so the UI never prints "null", "NaN" or "undefined".
 *
 * Digits are Western in both languages: operators compare these figures
 * against printed reports that use Western digits. The Arabic formatter pins
 * the numbering system (`ar-EG-u-nu-latn`) rather than letting the locale pick.
 *
 * The language is a parameter (not read from the page), so two finders in
 * different languages can share one document.
 */
import type { Lang, Translate } from './i18n.js';
export declare const DASH = "\u2014";
/** Distance in km, always one decimal: 118 -> "118.0", 121.44 -> "121.4". */
export declare function fmtKm(v: number | null | undefined, lang: Lang): string;
/** Fee / band number. Not money: no currency, trailing zeros trimmed. */
export declare function fmtFee(v: number | null | undefined, lang: Lang): string;
/** Minutes -> "1 h 37 min" / "48 min" (localised units). */
export declare function fmtDuration(min: number | null | undefined, t: Translate): string;
/** Integer count with thousands separators. */
export declare function fmtCount(v: number | null | undefined, lang: Lang): string;
/** A percentage, at most one decimal: 12 -> "12", 5.34 -> "5.3". The % sign is the caller's. */
export declare function fmtPct(v: number | null | undefined, lang: Lang): string;
/**
 * A YYYY-MM-DD trip day, or a range of two. These are calendar days, not
 * instants, so they are formatted in UTC: no device time zone can move one.
 */
export declare function fmtDayRange(first: string | null | undefined, last: string | null | undefined, lang: Lang): string;
/** Human-readable label for an estimate method. Unknown methods fall back to the raw key. */
export declare function methodLabel(method: string, t: Translate): string;
/** One-line description of what a method actually did. Empty for unknown methods. */
export declare function methodDescription(method: string, t: Translate): string;
export declare function confidenceLabel(c: string, t: Translate): string;
/** Two fee values agree when both are finite and equal within a hair. */
export declare function feesAgree(a: number | null | undefined, b: number | null | undefined): boolean;
/**
 * An OSM road name for display. Egyptian road names are mapped as "X, Y"
 * for "the X–Y road" ("طريق قنا, سفاجا"); shown as "طريق قنا – سفاجا".
 */
export declare function fmtRoadName(name: string): string;
/** Residential, unclassified and service roads: streets, not roads to name. */
export declare function isLocalRoad(roadClass: string): boolean;
export interface RoadLike {
    name: string | null;
    name_en?: string | null;
    ref: string | null;
    road_class?: string;
}
/**
 * The name to show for a road: its English name in the English UI when OSM
 * has one, else the name as mapped (Arabic). null for an unnamed road.
 */
export declare function shownRoadName(r: {
    name: string | null;
    name_en?: string | null;
}, lang: Lang): string | null;
/** A stretch's road in plain text, for titles and tooltips. */
export declare function roadLabel(r: RoadLike, lang: Lang, t: Translate): string;
