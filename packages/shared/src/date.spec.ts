import { describe, expect, it } from 'vitest';
import { BUSINESS_TIME_ZONE, businessDateIso } from './date';

describe('businessDateIso', () => {
  it('uses Asia/Karachi, which is five hours ahead of UTC', () => {
    expect(BUSINESS_TIME_ZONE).toBe('Asia/Karachi');
    expect(businessDateIso(new Date('2026-01-01T18:30:00.000Z'))).toBe('2026-01-01');
    expect(businessDateIso(new Date('2026-01-01T20:00:00.000Z'))).toBe('2026-01-02');
  });
});
