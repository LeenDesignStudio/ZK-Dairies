import { describe, expect, it } from 'vitest';
import { balanceDue } from './balance.js';

describe('balance due', () => {
  it('counts issued invoices and confirmed payments only', () => {
    const due = balanceDue(
      [
        { status: 'ISSUED', total: 28000 },
        { status: 'PAID', total: 15000 },
        { status: 'DRAFT', total: 9000 },
        { status: 'VOID', total: 4000 },
      ],
      [
        { status: 'CONFIRMED', amount: 15000 },
        { status: 'PENDING', amount: 28000 },
        { status: 'REJECTED', amount: 1000 },
      ],
    );
    expect(due).toBe(28000);
  });

  it('is zero when nothing has been issued', () => {
    expect(balanceDue([], [])).toBe(0);
  });
});
