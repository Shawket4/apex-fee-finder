/**
 * One language's strings and formatters, bundled so the finder and its map
 * carry a single object instead of threading `lang` through every call.
 * A finder builds a new one on `setLang`.
 */
import { type RoadLike } from './format.js';
import { type Lang, type MessageOverrides, type Translate } from './i18n.js';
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
    roadName(r: {
        name: string | null;
        name_en?: string | null;
    }): string | null;
    roadLabel(r: RoadLike): string;
}
export declare function createLocale(lang: Lang, overrides?: MessageOverrides): Locale;
