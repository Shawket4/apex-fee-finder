/**
 * One language's strings and formatters, bundled so the finder and its map
 * carry a single object instead of threading `lang` through every call.
 * A finder builds a new one on `setLang`.
 */

import {
  confidenceLabel,
  fmtCount,
  fmtDayRange,
  fmtDuration,
  fmtFee,
  fmtKm,
  fmtPct,
  methodDescription,
  methodLabel,
  roadLabel,
  shownRoadName,
  type RoadLike,
} from './format.js';
import { translator, type Lang, type MessageOverrides, type Translate } from './i18n.js';

export interface Locale {
  lang: Lang;
  dir: 'rtl' | 'ltr';
  t: Translate;
  km(v: number | null | undefined): string;
  fee(v: number | null | undefined): string;
  count(v: number | null | undefined): string;
  pct(v: number | null | undefined): string;
  duration(min: number | null | undefined): string;
  dayRange(first: string | null | undefined, last: string | null | undefined): string;
  method(m: string): string;
  methodDesc(m: string): string;
  confidence(c: string): string;
  roadName(r: { name: string | null; name_en?: string | null }): string | null;
  roadLabel(r: RoadLike): string;
}

export function createLocale(lang: Lang, overrides?: MessageOverrides): Locale {
  const t = translator(lang, overrides);
  return {
    lang,
    dir: lang === 'ar' ? 'rtl' : 'ltr',
    t,
    km: (v) => fmtKm(v, lang),
    fee: (v) => fmtFee(v, lang),
    count: (v) => fmtCount(v, lang),
    pct: (v) => fmtPct(v, lang),
    duration: (m) => fmtDuration(m, t),
    dayRange: (a, b) => fmtDayRange(a, b, lang),
    method: (m) => methodLabel(m, t),
    methodDesc: (m) => methodDescription(m, t),
    confidence: (c) => confidenceLabel(c, t),
    roadName: (r) => shownRoadName(r, lang),
    roadLabel: (r) => roadLabel(r, lang, t),
  };
}
