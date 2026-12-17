import { describe, expect, it } from 'vitest';
import { assertPaisa, formatPaisa, formatRupees } from './money';

describe('assertPaisa', () => {
  it('accepts a safe integer, including zero and negatives', () => {
    expect(assertPaisa(0)).toBe(0);
    expect(assertPaisa(1050)).toBe(1050);
    expect(assertPaisa(-50)).toBe(-50);
  });

  it('rejects floats, NaN and unsafe integers', () => {
    expect(() => assertPaisa(10.5)).toThrow(/integer number of paisa/);
    expect(() => assertPaisa(Number.NaN)).toThrow(/integer number of paisa/);
    expect(() => assertPaisa(Number.POSITIVE_INFINITY)).toThrow(/integer number of paisa/);
    expect(() => assertPaisa(Number.MAX_SAFE_INTEGER + 1)).toThrow(/integer number of paisa/);
  });
});

describe('formatPaisa', () => {
  it('formats whole rupees and leftover paisa without float rounding', () => {
    expect(formatPaisa(0)).toBe('PKR\u00a00.00');
    expect(formatPaisa(100)).toBe('PKR\u00a01.00');
    expect(formatPaisa(1050)).toBe('PKR\u00a010.50');
    expect(formatPaisa(100000)).toBe('PKR\u00a01,000.00');
    expect(formatPaisa(-50)).toBe('-PKR\u00a00.50');
  });

  it('rejects a non-integer before formatting', () => {
    expect(() => formatPaisa(10.5)).toThrow(/integer number of paisa/);
  });
});

describe('formatRupees', () => {
  it('drops the paisa only when there are none', () => {
    expect(formatRupees(100000)).toBe('PKR\u00a01,000');
    expect(formatRupees(1050)).toBe('PKR\u00a010.50');
    expect(formatRupees(0)).toBe('PKR\u00a00');
  });
});
