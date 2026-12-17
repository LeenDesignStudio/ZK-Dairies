export type PersonStatus = 'ACTIVE' | 'PAUSED' | 'NEW' | 'OVERDUE' | 'STOPPED' | 'LEAD';

export type Person = {
  id: string;
  name: string;
  phone: string;
  address: string;
  zoneId: string | null;
  zone: string;
  plan: { qty: number; unit: string; slot: 'MORNING' | 'EVENING' } | null;
  balance: number;
  since: string;
  status: PersonStatus;
};

export type PersonFilter = {
  q?: string;
  status?: PersonStatus;
  zoneId?: string;
  slot?: 'MORNING' | 'EVENING';
  due?: boolean;
};

const NEW_DAYS = 7;

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

/** Money owed past its date matters most, then a pause, then a recent start. */
export function personStatus(input: {
  plan: 'ACTIVE' | 'PAUSED' | 'CANCELLED' | null;
  overdue: boolean;
  since: string;
  today: string;
}): PersonStatus {
  if (input.overdue) {
    return 'OVERDUE';
  }
  if (input.plan === 'PAUSED') {
    return 'PAUSED';
  }
  if (input.plan !== 'ACTIVE') {
    return 'STOPPED';
  }
  return daysBetween(input.since, input.today) < NEW_DAYS ? 'NEW' : 'ACTIVE';
}

export function filterPeople(rows: readonly Person[], filter: PersonFilter): Person[] {
  const text = (filter.q ?? '').trim().toLowerCase();
  const digits = text.replace(/\D/g, '').replace(/^0/, '');
  return rows.filter((row) => {
    if (filter.status && row.status !== filter.status && !(filter.status === 'ACTIVE' && row.status === 'NEW')) {
      return false;
    }
    if (filter.zoneId && row.zoneId !== filter.zoneId) {
      return false;
    }
    if (filter.slot && row.plan?.slot !== filter.slot) {
      return false;
    }
    if (filter.due && row.balance <= 0) {
      return false;
    }
    if (text.length === 0) {
      return true;
    }
    return (
      row.name.toLowerCase().includes(text) ||
      row.address.toLowerCase().includes(text) ||
      (digits.length >= 3 && row.phone.replace(/\D/g, '').includes(digits))
    );
  });
}
