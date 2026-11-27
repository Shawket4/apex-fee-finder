import { describe, expect, it } from 'vitest';
import {
  DASH,
  confidenceLabel,
  feesAgree,
  fmtCount,
  fmtDayRange,
  fmtDuration,
  fmtFee,
  fmtKm,
  fmtPct,
  fmtRoadName,
  isLocalRoad,
  methodDescription,
  methodLabel,
  roadLabel,
  shownRoadName,
} from './format.js';
import { translator } from './i18n.js';

const en = translator('en');
const ar = translator('ar');

describe('numbers', () => {
  it('km always one decimal, Western digits in both languages', () => {
    expect(fmtKm(118, 'en')).toBe('118.0');
    expect(fmtKm(121.44, 'en')).toBe('121.4');
    expect(fmtKm(1234.56, 'en')).toBe('1,234.6');
    expect(fmtKm(118, 'ar')).toBe('118.0');
    expect(fmtKm(1234.56, 'ar')).toMatch(/^1.234[.,]6$/);
    expect(fmtKm(1234.56, 'ar')).not.toMatch(/[٠-٩]/);
  });

  it('fee trims zeros and never carries a currency', () => {
    expect(fmtFee(6, 'en')).toBe('6');
    expect(fmtFee(6.5, 'en')).toBe('6.5');
    expect(fmtFee(0, 'en')).toBe('0');
    expect(fmtFee(6.125, 'ar')).toBe('6.13');
  });

  it('count and percent', () => {
    expect(fmtCount(1234, 'en')).toBe('1,234');
    expect(fmtPct(12, 'en')).toBe('12');
    expect(fmtPct(5.34, 'en')).toBe('5.3');
  });

  it('every formatter turns null, undefined and NaN into a dash', () => {
    for (const v of [null, undefined, NaN, Infinity]) {
      expect(fmtKm(v as number, 'en')).toBe(DASH);
      expect(fmtFee(v as number, 'ar')).toBe(DASH);
      expect(fmtCount(v as number, 'en')).toBe(DASH);
      expect(fmtPct(v as number, 'en')).toBe(DASH);
      expect(fmtDuration(v as number, en)).toBe(DASH);
    }
    expect(fmtDuration(-1, en)).toBe(DASH);
    expect(fmtDayRange(null, undefined, 'en')).toBe(DASH);
  });
});

describe('durations', () => {
  it('reads as minutes, hours, or both, in the language', () => {
    expect(fmtDuration(48, en)).toBe('48 min');
    expect(fmtDuration(60, en)).toBe('1 h');
    expect(fmtDuration(97.4, en)).toBe('1 h 37 min');
    expect(fmtDuration(97, ar)).toBe('1 ساعة 37 دقيقة');
  });
});

describe('days', () => {
  it('formats calendar days in UTC, a range when they differ', () => {
    expect(fmtDayRange('2026-11-04', '2026-11-04', 'en')).toBe('4 Nov 2026');
    // ICU puts thin spaces around the range dash.
    expect(fmtDayRange('2026-08-20', '2026-11-25', 'en').replace(/\s/g, ' ')).toBe('20 Aug – 25 Nov 2026');
    expect(fmtDayRange('2026-08-20', null, 'en')).toBe('20 Aug 2026');
    expect(fmtDayRange('bogus', '2026-01-01', 'en')).toBe('1 Jan 2026');
    expect(fmtDayRange('2026-11-04', '2026-11-04', 'ar')).toContain('نوفمبر');
    expect(fmtDayRange('2026-11-04', '2026-11-04', 'ar')).toContain('2026');
  });
});

describe('labels', () => {
  it('estimate methods and confidence, with fallbacks', () => {
    expect(methodLabel('nearby_drop_off', en)).toBe('Nearby drop-off, same terminal');
    expect(methodLabel('brand_new_method', en)).toBe('brand new method');
    expect(methodDescription('similar_name', ar)).toContain('اسماً شبه مطابق');
    expect(methodDescription('brand_new_method', en)).toBe('');
    expect(confidenceLabel('high', en)).toBe('High confidence');
    expect(confidenceLabel('weird', ar)).toBe('درجة الثقة غير معروفة');
  });

  it('fees agree only when both are numbers and equal', () => {
    expect(feesAgree(6, 6)).toBe(true);
    expect(feesAgree(6, 6 + 1e-12)).toBe(true);
    expect(feesAgree(6, 7)).toBe(false);
    expect(feesAgree(null, null)).toBe(false);
  });
});

describe('road names', () => {
  it('"X, Y" reads "X – Y", Arabic comma too', () => {
    expect(fmtRoadName('طريق القناة, الميناء')).toBe('طريق القناة – الميناء');
    expect(fmtRoadName('Canal ،  Port   Road')).toBe('Canal – Port Road');
  });

  it('English name in the English UI when mapped, else the Arabic one', () => {
    const r = { name: 'طريق الصحراء الشرقي', name_en: 'Eastern Desert Road' };
    expect(shownRoadName(r, 'en')).toBe('Eastern Desert Road');
    expect(shownRoadName(r, 'ar')).toBe('طريق الصحراء الشرقي');
    expect(shownRoadName({ name: 'طريق الحقول', name_en: null }, 'en')).toBe('طريق الحقول');
    expect(shownRoadName({ name: 'طريق الحقول', name_en: '  ' }, 'en')).toBe('طريق الحقول');
    expect(shownRoadName({ name: null }, 'en')).toBeNull();
  });

  it('local streets are not roads to name', () => {
    expect(isLocalRoad('residential')).toBe(true);
    expect(isLocalRoad('service_other')).toBe(true);
    expect(isLocalRoad('trunk')).toBe(false);
    expect(roadLabel({ name: null, ref: null, road_class: 'residential' }, 'en', en)).toBe('Local streets');
    expect(roadLabel({ name: null, ref: null, road_class: 'trunk' }, 'en', en)).toBe('Road with no name on the map');
    expect(roadLabel({ name: null, ref: '99', road_class: 'trunk' }, 'en', en)).toBe('Road 99');
    expect(roadLabel({ name: 'A, B', ref: '7' }, 'ar', ar)).toBe('A – B (7)');
  });
});
