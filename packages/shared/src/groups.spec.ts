import { describe, expect, it } from 'vitest';
import { groupStaff } from './groups';

describe('staff by team and branch', () => {
  it('groups people who share a team and a branch', () => {
    expect(
      groupStaff([
        { id: '1', name: 'Sana', role: 'DISPATCHER', team: 'Morning', branch: 'DHA' },
        { id: '2', name: 'Ali', role: 'BILLING', team: 'Morning', branch: 'DHA' },
        { id: '3', name: 'Hina', role: 'SUPPORT_AGENT', team: null, branch: '  ' },
      ]),
    ).toEqual([
      {
        team: 'Morning',
        branch: 'DHA',
        people: [
          { id: '1', name: 'Sana', role: 'DISPATCHER' },
          { id: '2', name: 'Ali', role: 'BILLING' },
        ],
      },
      { team: 'Unassigned', branch: 'Unassigned', people: [{ id: '3', name: 'Hina', role: 'SUPPORT_AGENT' }] },
    ]);
  });
});