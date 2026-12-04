import { describe, expect, it } from 'vitest';
import { direction, messages, t } from './index';

describe('t', () => {
  it('returns English and Urdu for the same key', () => {
    expect(t('en', 'admin.title')).toBe('Operations dashboard');
    expect(t('ur', 'admin.title')).toBe('آپریشنز ڈیش بورڈ');
  });

  it('keeps both catalogs aligned and marks Urdu as right to left', () => {
    expect(Object.keys(messages.ur).sort()).toEqual(Object.keys(messages.en).sort());
    expect(direction('en')).toBe('ltr');
    expect(direction('ur')).toBe('rtl');
  });
});
