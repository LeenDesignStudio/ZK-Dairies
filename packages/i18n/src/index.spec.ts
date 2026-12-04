import { describe, expect, it } from 'vitest';
import { t } from './index';

describe('t', () => {
  it('returns English and Urdu for the same key', () => {
    expect(t('en', 'admin.title')).toBe('Operations dashboard');
    expect(t('ur', 'admin.title')).toBe('آپریشنز ڈیش بورڈ');
  });
});
