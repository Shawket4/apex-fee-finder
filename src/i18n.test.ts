import { describe, expect, it } from 'vitest';
import { messages, translator } from './i18n.js';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('string tables', () => {
  it('Arabic and English have exactly the same keys', () => {
    const ar = Object.keys(messages.ar).sort();
    const en = Object.keys(messages.en).sort();
    expect(ar.filter((k) => !en.includes(k))).toEqual([]);
    expect(en.filter((k) => !ar.includes(k))).toEqual([]);
  });

  it('every string takes the same placeholders in both languages', () => {
    for (const k of Object.keys(messages.en)) {
      expect(placeholders(messages.ar[k]!), k).toEqual(placeholders(messages.en[k]!));
    }
  });

  it('no empty strings, except the Arabic road-source note (it is never needed there)', () => {
    for (const lang of ['ar', 'en'] as const) {
      for (const [k, v] of Object.entries(messages[lang])) {
        if (lang === 'ar' && k === 'roads.source') continue;
        expect(v.trim(), `${lang} ${k}`).not.toBe('');
      }
    }
    expect(messages.ar['roads.source']).toBe('');
  });

  it('names no real customer in the shipped wording', () => {
    const all = JSON.stringify(messages);
    // Whole words: "البطاقة" (the card) is not a company.
    for (const name of ['Watanya', 'TAQA', 'وطنية', 'طاقة', 'Petrol Arrows', 'Petromin']) {
      expect(all).not.toMatch(new RegExp(`(^|[^\\p{L}])${name}($|[^\\p{L}])`, 'iu'));
    }
  });

  it('Arabic diff letters are Arabic, English ones Latin', () => {
    expect([...messages.ar['routes.diffLetters']!]).toEqual(['أ', 'ب', 'ج']);
    expect(messages.en['routes.diffLetters']).toBe('ABC');
  });
});

describe('translator', () => {
  it('interpolates every occurrence of a placeholder', () => {
    const t = translator('en');
    expect(t('group.recorded', { terminal: 'North Depot', n: 3 })).toBe('Recorded from North Depot (3)');
    expect(t('err.unknownResultType', { type: 'x' })).toBe('Unrecognised result type "x".');
  });

  it('falls back to English, then to the key', () => {
    const t = translator('ar', { en: { 'only.en': 'English only' } });
    expect(t('only.en')).toBe('English only');
    expect(t('no.such.key')).toBe('no.such.key');
  });

  it('overrides win per language', () => {
    const t = translator('ar', { ar: { 'note.fee.body': 'نص مخصص' }, en: { 'note.fee.body': 'Custom' } });
    expect(t('note.fee.body')).toBe('نص مخصص');
    expect(translator('en', { ar: { 'note.fee.body': 'نص مخصص' } })('note.fee.body')).toBe(messages.en['note.fee.body']);
  });

  it('keeps an intentionally empty string rather than falling back', () => {
    expect(translator('ar')('roads.source')).toBe('');
  });
});
