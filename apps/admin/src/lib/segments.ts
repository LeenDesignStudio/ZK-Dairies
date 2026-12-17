import type { MessageKey } from '@zk/i18n';
import type { Words } from '@/lib/page';

export const FIELDS = ['status', 'pausedDays', 'wallet', 'zone', 'slot', 'app', 'spend', 'language'] as const;
export type Field = (typeof FIELDS)[number];
export type Rule = { field: Field; value: string | number };
export type Segment = { id: string; name: string; rules: Rule[]; customers: number; updatedAt: string };
export type ZoneName = { id: string; name: string };

export const CHOICES: Partial<Record<Field, readonly string[]>> = {
  status: ['ACTIVE', 'PAUSED', 'INACTIVE'],
  slot: ['MORNING', 'EVENING'],
  app: ['NONE', 'SIGNED_IN'],
  language: ['EN', 'UR'],
};

/** "Status Paused, paused 14 days or more". */
export function rulesText(rules: readonly Rule[], zones: readonly ZoneName[], { w, money }: Words): string {
  return rules
    .map((rule) => {
      if (rule.field === 'app') {
        return w(`ops.seg.t.app.${rule.value}` as MessageKey);
      }
      const value =
        rule.field === 'wallet' || rule.field === 'spend'
          ? money(Number(rule.value))
          : rule.field === 'zone'
            ? (zones.find((zone) => zone.id === rule.value)?.name ?? String(rule.value))
            : rule.field === 'pausedDays'
              ? rule.value
              : w(`ops.seg.v.${rule.value}` as MessageKey);
      return w(`ops.seg.t.${rule.field}`, { value });
    })
    .join(', ');
}
