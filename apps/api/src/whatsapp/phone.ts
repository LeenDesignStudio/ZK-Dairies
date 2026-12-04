export function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  return `+${digits}`;
}

export function hubField(query: Record<string, unknown>, name: 'mode' | 'verify_token' | 'challenge'): string {
  const flat = query[`hub.${name}`];
  if (typeof flat === 'string') {
    return flat;
  }
  const hub = query.hub;
  if (typeof hub === 'object' && hub !== null && name in hub) {
    const value = (hub as Record<string, unknown>)[name];
    if (typeof value === 'string') {
      return value;
    }
  }
  return '';
}
