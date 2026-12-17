export type AuditChange = { key: string; from: string | number | boolean | null; to: string | number | boolean | null };

type Primitive = string | number | boolean | null;

const SKIPPED = new Set(['id', 'updatedAt', 'createdAt', 'ok', 'customerId', 'messageId', 'expiresIn']);
const LIMIT = 4;

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function primitive(value: unknown): Primitive | undefined {
  if (value === null || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'string') {
    return value.length > 80 ? `${value.slice(0, 77)}...` : value;
  }
  return Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === 'string' || typeof item === 'number')
    ? value.join(', ').slice(0, 80)
    : undefined;
}

/** What a person reads in the log. With a before state only the fields that moved are shown. */
export function auditChanges(before: unknown, after: unknown): AuditChange[] {
  const old = record(before);
  const next = record(after);
  const changes: AuditChange[] = [];
  for (const [key, value] of Object.entries(next)) {
    const to = primitive(value);
    if (SKIPPED.has(key) || key.endsWith('Id') || to === undefined) {
      continue;
    }
    const known = key in old;
    const from = known ? (primitive(old[key]) ?? null) : null;
    if ((known && from === to) || (!known && (to === null || to === ''))) {
      continue;
    }
    changes.push({ key, from, to });
    if (changes.length === LIMIT) {
      break;
    }
  }
  return changes;
}
