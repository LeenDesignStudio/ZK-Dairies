import { describe, expect, it } from 'vitest';
import { clock, duration, money, paisaOf, rupeesText, say } from './text';

describe('rider text', () => {
  it('reads typed rupees into paisa and refuses anything else', () => {
    expect(paisaOf('38,200')).toBe(3_820_000);
    expect(paisaOf('10.5')).toBe(1050);
    expect(paisaOf('-5')).toBeNull();
    expect(paisaOf('')).toBeNull();
    expect(rupeesText(3_820_000)).toBe('38200');
  });

  it('shows Karachi times, whole rupees, and filled messages', () => {
    expect(clock('en', '2026-12-06T00:52:00.000Z')).toBe('5:52 am');
    expect(money('en', 1_240_000)).toBe('PKR\u00a012,400');
    expect(duration('en', 222)).toBe('3 h 42 min');
    expect(say('en', 'run.stopOf', { number: 35, total: 78 })).toBe('Stop 35 of 78');
  });
});
