/**
 * All user-facing strings, keyed by language. Plain object, no library.
 *
 * Terminology follows apex-react's ar.json so the apps agree:
 *   Terminal المستودع · Drop-off نقطة التسليم · Distance المسافة · Fee الأجرة
 *   Company الشركة · km كم · Search بحث · Sign in/out تسجيل الدخول/الخروج
 *   band فئة
 *
 * Not translated, by design: names from the API (rendered verbatim) and the
 * English `explanation` / `detail` strings the service composes for estimates.
 *
 * Page chrome (masthead, language/theme controls, login page) is not here:
 * it belongs to the page that hosts the finder.
 */
export type Lang = 'ar' | 'en';
export type Messages = Record<string, string>;
/** Per-language string overrides, e.g. `{ en: { 'note.fee.body': '…' } }`. */
export type MessageOverrides = Partial<Record<Lang, Partial<Messages>>>;
export type Vars = Record<string, string | number>;
export type Translate = (key: string, vars?: Vars) => string;
/** The built-in string tables (read-only; pass `strings` to mountFeeFinder to override). */
export declare const messages: Readonly<Record<Lang, Readonly<Messages>>>;
export declare function isLang(v: unknown): v is Lang;
/**
 * A `t(key, vars)` for one language: looks `key` up (overrides first),
 * interpolating `{name}` placeholders. Falls back to English, then the key.
 */
export declare function translator(lang: Lang, overrides?: MessageOverrides): Translate;
