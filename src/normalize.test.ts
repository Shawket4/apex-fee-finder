import { describe, expect, it } from 'vitest';
import { matches, normalize } from './normalize.js';

describe('normalize', () => {
  it('folds Arabic letter variants', () => {
    expect(normalize('الإسكندرية')).toBe(normalize('الاسكندريه'));
    expect(normalize('أآإٱ')).toBe('اااا');
    expect(normalize('مستشفى')).toBe('مستشفي');
    expect(normalize('مؤسسة')).toBe('موسسه');
    expect(normalize('ک')).toBe('ك');
  });

  it('strips tashkeel and kashida', () => {
    expect(normalize('مَدْرَسَة')).toBe('مدرسه');
    expect(normalize('طـريـق')).toBe('طريق');
  });

  it('maps Arabic-Indic digits to Western', () => {
    expect(normalize('١٥ مايو')).toBe('15 مايو');
    expect(normalize('۱۲۳')).toBe('123');
  });

  it('lowercases, drops Latin accents, tidies punctuation and spaces', () => {
    expect(normalize('  Café   Déjà–Vu ')).toBe('cafe deja-vu');
    expect(normalize('Straße')).toBe('strasse');
    expect(normalize('“quoted” ‘single’')).toBe('"quoted" \'single\'');
  });

  it('null and empty are empty', () => {
    expect(normalize(null)).toBe('');
    expect(normalize(undefined)).toBe('');
    expect(normalize('')).toBe('');
  });
});

describe('matches', () => {
  it('finds a name from part of it, across variants', () => {
    expect(matches('١٥ مايو', 'مايو')).toBe(true);
    expect(matches('١٥ مايو', '15 مايو')).toBe(true);
    expect(matches('الإسكندرية', 'الاسكندريه')).toBe(true);
    expect(matches('North Depot', 'depot')).toBe(true);
    expect(matches('North Depot', 'south')).toBe(false);
  });

  it('an empty needle matches everything', () => {
    expect(matches('anything', '')).toBe(true);
    expect(matches(null, '')).toBe(true);
  });
});
