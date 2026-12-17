export type LeadStat = {
  area: string;
  status: 'OUT_OF_ZONE' | 'CONTACTED' | 'CONVERTED' | 'NOT_INTERESTED';
  month: string;
  wantedQty: number | null;
  wantedUnit: string | null;
};

/** Pack sizes read as litres: 1L, 0.5L, 500ml. Anything that is not a volume counts as nothing. */
export function litres(unit: string | null): number {
  const match = /^(\d+(?:\.\d+)?)\s*(ml|l)$/i.exec((unit ?? '').trim());
  if (!match?.[1] || !match[2]) {
    return 0;
  }
  return match[2].toLowerCase() === 'ml' ? Number(match[1]) / 1000 : Number(match[1]);
}

export function previousMonth(month: string): string {
  const [year = 0, number = 1] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 2, 1)).toISOString().slice(0, 7);
}

export function leadStats(rows: readonly LeadStat[], month: string) {
  const current = rows.filter((row) => row.month === month);
  const last = rows.filter((row) => row.month === previousMonth(month));
  const open = rows.filter((row) => row.status === 'OUT_OF_ZONE' || row.status === 'CONTACTED');
  const areas = new Map<string, number>();
  for (const row of open) {
    areas.set(row.area, (areas.get(row.area) ?? 0) + 1);
  }
  const top = [...areas.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return {
    thisMonth: current.length,
    change: current.length - last.length,
    topArea: top ? { name: top[0], count: top[1] } : null,
    converted: rows.filter((row) => row.status === 'CONVERTED').length,
    litresPerDay: open.reduce((sum, row) => sum + (row.wantedQty ?? 0) * litres(row.wantedUnit), 0),
    open: open.length,
  };
}
