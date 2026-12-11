export type StaffPlace = {
  id: string;
  name: string;
  role: string;
  team: string | null;
  branch: string | null;
};

export type StaffGroup = {
  team: string;
  branch: string;
  people: { id: string; name: string; role: string }[];
};

/** Staff sitting in the same team and branch. A blank place is Unassigned. */
export function groupStaff(rows: readonly StaffPlace[]): StaffGroup[] {
  const groups = new Map<string, StaffGroup>();
  for (const row of rows) {
    const team = label(row.team);
    const branch = label(row.branch);
    const key = `${team}\n${branch}`;
    const group = groups.get(key) ?? { team, branch, people: [] };
    group.people.push({ id: row.id, name: row.name, role: row.role });
    groups.set(key, group);
  }
  return [...groups.values()];
}

function label(value: string | null): string {
  const trimmed = value?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : 'Unassigned';
}
