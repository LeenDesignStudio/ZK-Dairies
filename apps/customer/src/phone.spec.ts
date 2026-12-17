import { describe, expect, it } from 'vitest';
import { fullPhone, nicePhone } from './phone';

describe('phone numbers', () => {
  it('accepts the usual ways to type a mobile number', () => {
    for (const text of ['300 123 4567', '0300-1234567', '+92 300 1234567', '00923001234567']) {
      expect(fullPhone(text)).toBe('+923001234567');
    }
  });

  it('refuses landlines and short numbers', () => {
    expect(fullPhone('042 111 222 333')).toBeNull();
    expect(fullPhone('300 123')).toBeNull();
  });

  it('groups digits for reading', () => {
    expect(nicePhone('+923001234567')).toContain('+92 300 123 4567');
  });
});
