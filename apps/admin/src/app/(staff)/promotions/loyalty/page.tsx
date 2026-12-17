'use client';

import { useState } from 'react';
import { DataTable, Notice, TextField, Toggle, buttons } from '@/components/kit';
import { PromoHeader } from '@/components/promo-header';
import { Panel } from '@/components/screen';
import { rupeesToPaisa } from '@/lib/money';
import { useAct, useCan, useLoad, useWords } from '@/lib/page';

type Rule = { id: string; name: string; everyN: number; creditAmount: number; active: boolean };

export default function LoyaltyPage() {
  const { w, money } = useWords();
  const canWrite = useCan('billing.write');
  const { data, error, reload } = useLoad<Rule[]>('/loyalty/rules');
  const { busy, error: failed, setError, act } = useAct();
  const [name, setName] = useState('');
  const [every, setEvery] = useState('');
  const [credit, setCredit] = useState('');

  const add = async () => {
    const creditAmount = rupeesToPaisa(credit);
    if (!creditAmount || creditAmount < 0) {
      setError(w('ops.wallet.badAmount'));
      return;
    }
    if (await act('POST', '/loyalty/rules', { name: name.trim(), everyN: Number(every), creditAmount })) {
      setName('');
      setEvery('');
      setCredit('');
      await reload();
    }
  };
  const toggle = async (rule: Rule, active: boolean) => {
    if (await act('PATCH', `/loyalty/rules/${rule.id}`, { active })) {
      await reload();
    }
  };

  return (
    <div className="space-y-5">
      <PromoHeader active="/promotions/loyalty" />
      {error || failed ? <Notice tone="danger">{error || failed}</Notice> : null}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Panel title={w('ops.promo.loyaltyRules')}>
          <DataTable
            rows={data ?? []}
            rowKey={(row) => row.id}
            empty={w('ops.none')}
            columns={[
              { key: 'name', label: w('ops.name'), cell: (row) => <span className="font-semibold">{row.name}</span> },
              { key: 'rule', label: w('ops.promo.rules'), cell: (row) => w('ops.promo.loyaltyLead', { amount: money(row.creditAmount), count: row.everyN }) },
              { key: 'active', label: w('ops.active'), end: true, cell: (row) => <span className="inline-flex"><Toggle label={`${row.name} · ${w('ops.active')}`} checked={row.active} disabled={!canWrite || busy} onChange={(active) => void toggle(row, active)} /></span> },
            ]}
          />
        </Panel>
        {canWrite ? (
          <Panel title={w('ops.promo.loyaltyNew')}>
            <div className="space-y-3.5">
              <TextField label={w('ops.name')} value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />
              <TextField label={w('ops.promo.everyN')} type="number" min={1} max={365} value={every} onChange={(event) => setEvery(event.target.value)} />
              <TextField label={w('ops.promo.credit')} inputMode="decimal" value={credit} onChange={(event) => setCredit(event.target.value)} />
              <button type="button" className={`${buttons.primary} w-full`} disabled={busy || !name.trim() || !every || !credit} onClick={() => void add()}>{w('ops.promo.addRule')}</button>
            </div>
          </Panel>
        ) : null}
      </div>
    </div>
  );
}
