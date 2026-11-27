/**
 * Search normalisation for Arabic and English, ported from apex-react
 * (`src/shared/lib/normalize.ts`) so both apps match the same way.
 *
 * Differences from the source, on purpose:
 * - The kaf handling there did `ك→ک` and then `[كک]→ك`, a redundant round
 *   trip; here it is one replacement.
 * - `highlightMatches` is not ported. It assumed normalised and original
 *   strings share indices, which is false whenever normalisation changes
 *   length (tashkeel removal, ligatures, `ß`→`ss`). We do not highlight.
 * - `matchesAny` / `matchesAll` are unused here and dropped.
 */

const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';
const EXTENDED_ARABIC_INDIC = '۰۱۲۳۴۵۶۷۸۹';

const LATIN_VARIANTS: Record<string, string> = {
  à: 'a', á: 'a', â: 'a', ã: 'a', ä: 'a', å: 'a', ā: 'a', ă: 'a', ą: 'a', æ: 'ae',
  ç: 'c', ć: 'c', č: 'c', ĉ: 'c', ċ: 'c',
  è: 'e', é: 'e', ê: 'e', ë: 'e', ē: 'e', ĕ: 'e', ė: 'e', ę: 'e', ě: 'e',
  ì: 'i', í: 'i', î: 'i', ï: 'i', ī: 'i', ĭ: 'i', į: 'i', ı: 'i',
  ñ: 'n', ń: 'n', ň: 'n', ņ: 'n',
  ò: 'o', ó: 'o', ô: 'o', õ: 'o', ö: 'o', ō: 'o', ŏ: 'o', ő: 'o', ø: 'o', œ: 'oe',
  ś: 's', š: 's', ş: 's', ș: 's', ŝ: 's',
  ț: 't', ť: 't', ţ: 't',
  ù: 'u', ú: 'u', û: 'u', ü: 'u', ū: 'u', ŭ: 'u', ů: 'u', ű: 'u', ų: 'u',
  ý: 'y', ÿ: 'y', ŷ: 'y',
  ź: 'z', ž: 'z', ż: 'z',
  ß: 'ss',
};
const LATIN_VARIANT_RE = new RegExp(`[${Object.keys(LATIN_VARIANTS).join('')}]`, 'g');

/**
 * Lowercase, strip diacritics (Arabic tashkeel and Latin accents), fold Arabic
 * letter variants (alef, yaa, taa marbuta, waw hamza, kaf, Persian yaa), map
 * Arabic-Indic digits to Western, remove kashida, normalise quotes, dashes and
 * whitespace. Null/undefined → ''.
 */
export function normalize(text: string | null | undefined): string {
  if (!text) return '';
  let s = String(text).toLowerCase().normalize('NFKD');

  // --- Arabic ---
  s = s.replace(/[ً-ٰٟۖ-ۜ۟-۪ۤۧۨ-ۭ]/g, ''); // tashkeel & marks
  s = s.replace(/[إأآٱ]/g, 'ا'); // alef variants
  s = s.replace(/[ىئی]/g, 'ي'); // alef maksura, yaa hamza, Persian yaa
  s = s.replace(/ة/g, 'ه'); // taa marbuta
  s = s.replace(/ؤ/g, 'و'); // waw hamza
  s = s.replace(/ۀ/g, 'ه'); // Persian/Urdu haa
  s = s.replace(/ک/g, 'ك'); // Persian kaf → Arabic kaf (single pass)
  s = s.replace(/ﻻ/g, 'لا').replace(/ﷲ/g, 'الله'); // ligatures
  s = s.replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC.indexOf(d)));
  s = s.replace(/[۰-۹]/g, (d) => String(EXTENDED_ARABIC_INDIC.indexOf(d)));
  s = s.replace(/ـ/g, ''); // kashida

  // --- Latin ---
  s = s.replace(/[̀-ͯ]/g, ''); // combining marks left by NFKD
  s = s.replace(LATIN_VARIANT_RE, (c) => LATIN_VARIANTS[c] ?? c);

  // --- punctuation & whitespace ---
  s = s.replace(/[‘’‚‛]/g, "'").replace(/[“”„‟]/g, '"');
  s = s.replace(/[‐‑‒–—―−]/g, '-');
  s = s.replace(/\s+/g, ' ');

  return s.trim();
}

/** True when the normalised needle occurs in the normalised haystack. Empty needle matches everything. */
export function matches(haystack: string | null | undefined, needle: string): boolean {
  if (!needle) return true;
  return normalize(haystack).includes(normalize(needle));
}
