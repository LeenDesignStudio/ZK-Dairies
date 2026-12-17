import type { PrismaClient } from '@zk/db';

export type StaffName = { name: string; role: string };

/** Names and first roles for a set of staff ids. */
export async function staffNames(prisma: PrismaClient, ids: readonly (string | null)[]): Promise<Map<string, StaffName>> {
  const wanted = [...new Set(ids.filter((id): id is string => id !== null))];
  if (wanted.length === 0) {
    return new Map();
  }
  const rows = await prisma.user.findMany({
    where: { id: { in: wanted } },
    select: { id: true, name: true, roles: { select: { role: { select: { name: true } } }, take: 1 } },
  });
  return new Map(rows.map((row) => [row.id, { name: row.name, role: row.roles[0]?.role.name ?? '' }]));
}

/** One CSV cell. A leading sign or formula mark is quoted so a spreadsheet reads it as text. */
export function csvCell(value: string | number | null): string {
  if (typeof value === 'number') {
    return String(value);
  }
  const text = value ?? '';
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function csvOf(rows: readonly (readonly (string | number | null)[])[]): string {
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}
