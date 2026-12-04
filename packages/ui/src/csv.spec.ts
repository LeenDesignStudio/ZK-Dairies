import { describe, expect, it } from 'vitest';
import { toCsv } from './csv.js';

describe('toCsv', () => {
  it('quotes commas, quotes and line breaks', () => {
    expect(toCsv(['Name', 'Note'], [['A, B', 'say "hi"'], ['plain', 'line\nbreak']])).toBe(
      'Name,Note\n"A, B","say ""hi"""\nplain,"line\nbreak"',
    );
  });
});
