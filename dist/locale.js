/**
 * One language's strings and formatters, bundled so the finder and its map
 * carry a single object instead of threading `lang` through every call.
 * A finder builds a new one on `setLang`.
 */
import { confidenceLabel, fmtCount, fmtDayRange, fmtDuration, fmtFee, fmtKm, fmtPct, methodDescription, methodLabel, roadLabel, shownRoadName, } from './format.js';
import { translator } from './i18n.js';
export function createLocale(lang, overrides) {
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
