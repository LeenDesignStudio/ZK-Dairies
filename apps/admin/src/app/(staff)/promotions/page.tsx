'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Dialog } from '@/components/dialog';
import { Badge, DataTable, Notice, TextField, buttons } from '@/components/kit';
import { PromoHeader } from '@/components/promo-header';
import { Panel, StatCard, panel } from '@/components/screen';
import { rupeesToPaisa } from '@/lib/money';
import { useAct, useCan, useLoad, useWords, type Words } from '@/lib/page';

type Promo = {
  id: string;
  code: string;
  kind: 'PERCENT' | 'FIXED';
  amount: number;
  minTopUp: number;
  perUserLimit: number;
  totalLimit: number | null;
  firstTopUpOnly: boolean;
  endsAt: string | null;
  active: boolean;
  maxCredit?: number | null;
  used: number;
  zones: string[];
  ended: boolean;
};
type Summary = { activeCodes: number; redeemedThisMonth: number; referralSignUps: number; flagged: number };
type Rules = { cashbackPercent: number; referralPaisa: number; velocityPerDay: number };
type Loyalty = { id: string; name: string; everyN: number; creditAmount: number; active: boolean };

function ruleText(promo: Promo, { w, money, day }: Words): string {
  return [
    promo.firstTopUpOnly ? w('ops.promo.rule.first') : '',
    promo.minTopUp > 0 ? w('ops.promo.rule.min', { amount: money(promo.minTopUp) }) : '',
    promo.maxCredit ? w('ops.promo.rule.max', { amount: money(promo.maxCredit) }) : '',
    promo.zones.length > 0 ? w('ops.promo.rule.zones', { zones: promo.zones.join(', ') }) : '',
    w('ops.promo.rule.each', { count: promo.perUserLimit }),
    promo.endsAt && !promo.ended ? w('ops.promo.rule.until', { date: day(promo.endsAt) }) : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export default function PromotionsPage() {
  const words = useWords();
  const { w, money, number, day } = words;
  const canWrite = useCan('billing.write');
  const promos = useLoad<Promo[]>('/promos');
  const summary = useLoad<Summary>('/rewards/summary');
  const rules = useLoad<Rules>('/rewards/settings');
  const loyalty = useLoad<Loyalty[]>('/loyalty/rules');
  const { busy, error, act } = useAct();
  const [editing, setEditing] = useState(false);
  const loyal = loyalty.data?.find((rule) => rule.active);
  const toggle = async (promo: Promo) => {
    if (await act('PATCH', `/promos/${promo.id}`, { active: !promo.active })) {
      await Promise.all([promos.reload(), summary.reload()]);
    }
  };

  return (
    <div className="space-y-5">
      <PromoHeader active="/promotions">
        {canWrite ? <Link href="/promotions/new" className={buttons.primary}>{w('ops.promo.new')}</Link> : null}
      </PromoHeader>
      {promos.error || error ? <Notice tone="danger">{promos.error || error}</Notice> : null}
      {summary.data ? (
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label={w('ops.promo.activeCodes')} value={number(summary.data.activeCodes)} />
          <StatCard label={w('ops.promo.redeemed')} value={number(summary.data.redeemedThisMonth)} />
          <StatCard label={w('ops.promo.signups')} value={number(summary.data.referralSignUps)} />
          <StatCard label={w('ops.promo.flagged')} value={number(summary.data.flagged)} tone={summary.data.flagged > 0 ? 'amber' : undefined} />
        </div>
      ) : null}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Panel title={w('ops.promo.codes')}>
          <DataTable
            rows={promos.data ?? []}
            rowKey={(row) => row.id}
            empty={w('ops.none')}
            columns={[
              { key: 'code', label: w('ops.promo.code'), cell: (row) => <span className="font-bold" dir="ltr">{row.code}</span> },
              { key: 'offer', label: w('ops.promo.offer'), cell: (row) => w(`ops.promo.offer.${row.kind}`, { amount: row.kind === 'PERCENT' ? row.amount : money(row.amount) }) },
              { key: 'rules', label: w('ops.promo.rules'), cell: (row) => <span className="text-[#4A5A52]">{ruleText(row, words)}</span> },
              { key: 'used', label: w('ops.promo.used'), end: true, cell: (row) => <span className="whitespace-nowrap" dir="ltr">{row.totalLimit ? `${number(row.used)} / ${number(row.totalLimit)}` : number(row.used)}</span> },
              {
                key: 'status',
                label: w('ops.status'),
                cell: (row) => (
                  <span title={row.endsAt ? day(row.endsAt) : undefined}>
                    <Badge tone={row.ended || !row.active ? 'neutral' : 'success'}>{w(row.ended ? 'ops.promo.ended' : row.active ? 'ops.active' : 'ops.off')}</Badge>
                  </span>
                ),
              },
              ...(canWrite
                ? [{
                    key: 'action',
                    label: '',
                    end: true,
                    cell: (row: Promo) =>
                      row.ended ? null : (
                        <button type="button" className={`${row.active ? buttons.dangerLink : buttons.link} whitespace-nowrap`} disabled={busy} onClick={() => void toggle(row)}>
                          {w(row.active ? 'ops.promo.turnOff' : 'ops.promo.turnOn')}
                        </button>
                      ),
                  }]
                : []),
            ]}
          />
        </Panel>
        <section className={`${panel} space-y-4`}>
          <h2 className="text-base font-semibold text-[#0E2218]">{w('ops.promo.rewards')}</h2>
          {rules.data ? (
            <>
              <Rule title={w('ops.promo.referral')} text={w('ops.promo.referralLead', { amount: money(rules.data.referralPaisa) })} />
              {loyal ? <Rule title={w('ops.promo.loyalty')} text={w('ops.promo.loyaltyLead', { amount: money(loyal.creditAmount), count: loyal.everyN })} /> : null}
              <Rule title={w('ops.promo.cashback')} text={w('ops.promo.cashbackLead', { percent: rules.data.cashbackPercent })} />
              <Rule title={w('ops.promo.fraud')} text={w('ops.promo.fraudLead', { count: rules.data.velocityPerDay })} />
              {canWrite ? <button type="button" className={`${buttons.secondary} w-full`} onClick={() => setEditing(true)}>{w('ops.promo.edit')}</button> : null}
            </>
          ) : null}
        </section>
      </div>
      {editing && rules.data ? (
        <EditRules
          rules={rules.data}
          onClose={() => setEditing(false)}
          onDone={() => {
            setEditing(false);
            void rules.reload();
          }}
        />
      ) : null}
    </div>
  );
}

function Rule({ title, text }: { title: string; text: string }) {
  return (
    <div className="border-b border-[#E2E9E5] pb-3.5 last-of-type:border-0 last-of-type:pb-0">
      <p className="text-sm font-semibold text-[#0E2218]">{title}</p>
      <p className="mt-0.5 text-sm text-[#4A5A52]">{text}</p>
    </div>
  );
}

function EditRules({ rules, onClose, onDone }: { rules: Rules; onClose: () => void; onDone: () => void }) {
  const { w } = useWords();
  const { busy, error, setError, act } = useAct();
  const [referral, setReferral] = useState(String(rules.referralPaisa / 100));
  const [cashback, setCashback] = useState(String(rules.cashbackPercent));
  const [velocity, setVelocity] = useState(String(rules.velocityPerDay));
  const save = async () => {
    const referralPaisa = rupeesToPaisa(referral);
    if (referralPaisa === null || referralPaisa < 0) {
      setError(w('ops.wallet.badAmount'));
      return;
    }
    if (await act('PATCH', '/rewards/settings', { referralPaisa, cashbackPercent: Number(cashback), velocityPerDay: Number(velocity) })) {
      onDone();
    }
  };
  return (
    <Dialog
      title={w('ops.promo.edit')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={buttons.secondary} onClick={onClose}>{w('ops.cancel')}</button>
          <button type="button" className={buttons.primary} disabled={busy} onClick={() => void save()}>{w('ops.save')}</button>
        </>
      }
    >
      <TextField label={w('ops.promo.referralAmount')} inputMode="decimal" value={referral} onChange={(event) => setReferral(event.target.value)} />
      <TextField label={w('ops.promo.cashbackPercent')} type="number" min={0} max={100} value={cashback} onChange={(event) => setCashback(event.target.value)} />
      <TextField label={w('ops.promo.velocity')} type="number" min={1} max={100} value={velocity} onChange={(event) => setVelocity(event.target.value)} />
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </Dialog>
  );
}
