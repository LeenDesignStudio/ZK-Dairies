import { describe, expect, it } from 'vitest';
import { placeholderLines } from './deploy-check.mjs';

describe('deploy env check', () => {
  it('blocks a file that still has placeholders and ignores comments', () => {
    expect(placeholderLines('JWT_ACCESS_SECRET=replace-this-secret\n# replace-this in a comment')).toEqual([
      'JWT_ACCESS_SECRET=replace-this-secret',
    ]);
    expect(placeholderLines('JWT_ACCESS_SECRET=local-access-secret-0123456789abcdef')).toEqual([]);
  });
});
