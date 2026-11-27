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
/**
 * Lowercase, strip diacritics (Arabic tashkeel and Latin accents), fold Arabic
 * letter variants (alef, yaa, taa marbuta, waw hamza, kaf, Persian yaa), map
 * Arabic-Indic digits to Western, remove kashida, normalise quotes, dashes and
 * whitespace. Null/undefined → ''.
 */
export declare function normalize(text: string | null | undefined): string;
/** True when the normalised needle occurs in the normalised haystack. Empty needle matches everything. */
export declare function matches(haystack: string | null | undefined, needle: string): boolean;
