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

export const DASH = '—';

const cache = new Map<string, Intl.NumberFormat>();

function nf(lang: Lang, minFrac: number, maxFrac: number): Intl.NumberFormat {
  const locale = lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en';
  const key = `${locale}|${minFrac}|${maxFrac}`;
  let f = cache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, { minimumFractionDigits: minFrac, maximumFractionDigits: maxFrac });
    cache.set(key, f);
  }
  return f;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Distance in km, always one decimal: 118 -> "118.0", 121.44 -> "121.4". */
export function fmtKm(v: number | null | undefined, lang: Lang): string {
  return isNum(v) ? nf(lang, 1, 1).format(v) : DASH;
}

/** Fee / band number. Not money: no currency, trailing zeros trimmed. */
export function fmtFee(v: number | null | undefined, lang: Lang): string {
  return isNum(v) ? nf(lang, 0, 2).format(v) : DASH;
}

/** Minutes -> "1 h 37 min" / "48 min" (localised units). */
export function fmtDuration(min: number | null | undefined, t: Translate): string {
  if (!isNum(min) || min < 0) return DASH;
  const total = Math.round(min);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return t('unit.minutes', { m });
  return m === 0 ? t('unit.hours', { h }) : t('unit.hoursMinutes', { h, m });
}

/** Integer count with thousands separators. */
export function fmtCount(v: number | null | undefined, lang: Lang): string {
  return isNum(v) ? nf(lang, 0, 0).format(v) : DASH;
}

/** A percentage, at most one decimal: 12 -> "12", 5.34 -> "5.3". The % sign is the caller's. */
export function fmtPct(v: number | null | undefined, lang: Lang): string {
  return isNum(v) ? nf(lang, 0, 1).format(v) : DASH;
}

/**
 * A YYYY-MM-DD trip day, or a range of two. These are calendar days, not
 * instants, so they are formatted in UTC: no device time zone can move one.
 */
export function fmtDayRange(first: string | null | undefined, last: string | null | undefined, lang: Lang): string {
  const a = parseDay(first);
  const b = parseDay(last);
  if (!a && !b) return DASH;
  const locale = lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
  const df = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  if (!a || !b || a.getTime() === b.getTime()) return df.format((a ?? b) as Date);
  return df.formatRange(a, b);
}

function parseDay(s: string | null | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? '');
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
}

/** Human-readable label for an estimate method. Unknown methods fall back to the raw key. */
export function methodLabel(method: string, t: Translate): string {
  const key = `method.${method}`;
  const s = t(key);
  return s === key ? method.replace(/_/g, ' ') : s;
}

/** One-line description of what a method actually did. Empty for unknown methods. */
export function methodDescription(method: string, t: Translate): string {
  const key = `methodDesc.${method}`;
  const s = t(key);
  return s === key ? '' : s;
}

export function confidenceLabel(c: string, t: Translate): string {
  if (c === 'high' || c === 'medium' || c === 'low') return t(`conf.${c}`);
  return t('conf.unknown');
}

/** Two fee values agree when both are finite and equal within a hair. */
export function feesAgree(a: number | null | undefined, b: number | null | undefined): boolean {
  return isNum(a) && isNum(b) && Math.abs(a - b) < 1e-9;
}

/**
 * An OSM road name for display. Egyptian road names are mapped as "X, Y"
 * for "the X–Y road" ("طريق قنا, سفاجا"); shown as "طريق قنا – سفاجا".
 */
export function fmtRoadName(name: string): string {
  return name.replace(/\s*[,،]\s*/g, ' – ').replace(/\s+/g, ' ').trim();
}

const ROAD_CLASSES = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);

/** Residential, unclassified and service roads: streets, not roads to name. */
export function isLocalRoad(roadClass: string): boolean {
  return !ROAD_CLASSES.has(roadClass);
}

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
export function shownRoadName(r: { name: string | null; name_en?: string | null }, lang: Lang): string | null {
  const en = lang === 'en' ? r.name_en?.trim() : '';
  if (en) return fmtRoadName(en);
  return r.name ? fmtRoadName(r.name) : null;
}

/** A stretch's road in plain text, for titles and tooltips. */
export function roadLabel(r: RoadLike, lang: Lang, t: Translate): string {
  const name = shownRoadName(r, lang);
  if (name) return r.ref ? `${name} (${r.ref})` : name;
  if (r.ref) return t('roads.ref', { ref: r.ref });
  return r.road_class && isLocalRoad(r.road_class) ? t('roads.local') : t('roads.unnamed');
}
