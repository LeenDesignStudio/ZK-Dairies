'use client';

import { useEffect, useState } from 'react';
import { Badge, DataTable, Notice, SelectField, TextField, Toggle, buttons } from '@/components/kit';
import { PromoHeader } from '@/components/promo-header';
import { Panel, StatCard } from '@/components/screen';
import { rupeesToPaisa } from '@/lib/money';
import { useAct, useCan, useLoad, useWords } from '@/lib/page';

type Scope = 'ANY' | 'ORDER' | 'DELIVERY';
type Settings = { active: boolean; friendScope: Scope; friendMax: number; referrerAmount: number; referrerScope: Scope };
type Rate = { productId: string; product: string; unit: string; price: number; perUnit: number; active: boolean };
type Row = {
  id: string;
  code: string;
  referrer: string;
  friend: string;
  joinedAt: string;
  friendAmount: number | null;
  friendAppliedAt: string | null;
  referrerAmount: number | null;
  referrerAppliedAt: string | null;
};
type List = { rows: Row[]; summary: { joined: number; ordered: number; friendSaved: number; referrerSaved: number } };

const rupees = (paisa: number) => (paisa === 0 ? '' : String(paisa / 100));

export default function SignupReferralsPage() {
  const { w, money, dayWord } = useWords();
  const canWrite = useCan('billing.write');
  const settings = useLoad<Settings>('/signup-referrals/settings');
  const rates = useLoad<Rate[]>('/signup-referrals/rates');
  const list = useLoad<List>('/signup-referrals');
  const { busy, error: failed, setError, act } = useAct();
  const [saved, setSaved] = useState(false);
  const [form, setForm] = useState({ active: true, friendScope: 'ANY' as Scope, friendMax: '', referrerAmount: '', referrerScope: 'ANY' as Scope });
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    const data = settings.data;
    if (data) {
      setForm({ active: data.active, friendScope: data.friendScope, friendMax: rupees(data.friendMax), referrerAmount: rupees(data.referrerAmount), referrerScope: data.referrerScope });
    }
  }, [settings.data]);

  const scopes = [
    { value: 'ANY', label: w('ops.referral.scopeAny') },
    { value: 'ORDER', label: w('ops.referral.scopeOrder') },
    { value: 'DELIVERY', label: w('ops.referral.scopeDelivery') },
  ];

  const amount = (text: string): number | null => {
    if (text.trim() === '') {
      return 0;
    }
    const paisa = rupeesToPaisa(text);
    return paisa === null || paisa < 0 ? null : paisa;
  };

  const save = async () => {
    setSaved(false);
    const friendMax = amount(form.friendMax);
    const referrerAmount = amount(form.referrerAmount);
    if (friendMax === null || referrerAmount === null) {
      setError(w('ops.wallet.badAmount'));
      return;
    }
    const body = { active: form.active, friendScope: form.friendScope, friendMax, referrerAmount, referrerScope: form.referrerScope };
    if (await act('PATCH', '/signup-referrals/settings', body)) {
      setSaved(true);
      await settings.reload();
    }
  };

  const saveRate = async (rate: Rate, active = rate.active) => {
    const text = drafts[rate.productId] ?? rupees(rate.perUnit);
    const perUnit = amount(text);
    if (perUnit === null) {
      setError(w('ops.wallet.badAmount'));
      return;
    }
    if (await act('PUT', `/signup-referrals/rates/${rate.productId}`, { perUnit, active: perUnit > 0 && active })) {
      setDrafts(({ [rate.productId]: _, ...rest }) => rest);
      await rates.reload();
    }
  };

  const error = settings.error || rates.error || list.error || failed;
  const summary = list.data?.summary;
  return (
    <div className="space-y-5">
      <PromoHeader active="/promotions/signup-referrals" />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {saved ? <Notice tone="success">{w('ops.saved')}</Notice> : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={w('ops.referral.joined')} value={String(summary?.joined ?? 0)} />
        <StatCard label={w('ops.referral.ordered')} value={String(summary?.ordered ?? 0)} />
        <StatCard label={w('ops.referral.friendSaved')} value={money(summary?.friendSaved ?? 0)} />
        <StatCard label={w('ops.referral.referrerSaved')} value={money(summary?.referrerSaved ?? 0)} />
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Panel title={w('ops.referral.rates')}>
          <p className="mb-3 text-sm text-[#4A5A52]">{w('ops.referral.ratesLead')}</p>
          <DataTable
            rows={rates.data ?? []}
            rowKey={(row) => row.productId}
            empty={w('ops.none')}
            columns={[
              { key: 'product', label: w('ops.referral.product'), cell: (row) => <span className="font-semibold">{row.product} <span className="font-normal text-[#4A5A52]">· {row.unit}</span></span> },
              { key: 'price', label: w('ops.referral.price'), cell: (row) => money(row.price) },
              {
                key: 'perUnit',
                label: w('ops.referral.perUnit'),
                cell: (row) => (
                  <input
                    aria-label={`${row.product} ${row.unit} · ${w('ops.referral.perUnit')}`}
                    className="w-24 rounded-lg border border-[#D5DED8] px-2 py-1 text-sm"
                    inputMode="decimal"
                    placeholder="0"
                    disabled={!canWrite || busy}
                    value={drafts[row.productId] ?? rupees(row.perUnit)}
                    onChange={(event) => setDrafts((all) => ({ ...all, [row.productId]: event.target.value }))}
                    onBlur={() => (drafts[row.productId] !== undefined ? void saveRate(row, row.perUnit === 0 || row.active) : undefined)}
                  />
                ),
              },
              {
                key: 'active',
                label: w('ops.active'),
                end: true,
                cell: (row) => (
                  <span className="inline-flex">
                    <Toggle label={`${row.product} ${row.unit} · ${w('ops.active')}`} checked={row.active} disabled={!canWrite || busy || row.perUnit === 0} onChange={(active) => void saveRate(row, active)} />
                  </span>
                ),
              },
            ]}
          />
        </Panel>
        <Panel title={w('ops.referral.settings')}>
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold">{w('ops.referral.on')}</span>
              <Toggle label={w('ops.referral.on')} checked={form.active} disabled={!canWrite || busy} onChange={(active) => setForm({ ...form, active })} />
            </div>
            <h3 className="pt-1 text-sm font-semibold text-[#1F6B47]">{w('ops.referral.friendTitle')}</h3>
            <SelectField label={w('ops.referral.friendScope')} options={scopes} value={form.friendScope} disabled={!canWrite} onChange={(event) => setForm({ ...form, friendScope: event.target.value as Scope })} />
            <TextField label={w('ops.referral.friendMax')} hint={w('ops.referral.friendMaxHint')} inputMode="decimal" value={form.friendMax} disabled={!canWrite} onChange={(event) => setForm({ ...form, friendMax: event.target.value })} />
            <h3 className="pt-1 text-sm font-semibold text-[#1F6B47]">{w('ops.referral.referrerTitle')}</h3>
            <TextField label={w('ops.referral.referrerAmount')} inputMode="decimal" value={form.referrerAmount} disabled={!canWrite} onChange={(event) => setForm({ ...form, referrerAmount: event.target.value })} />
            <SelectField label={w('ops.referral.referrerScope')} options={scopes} value={form.referrerScope} disabled={!canWrite} onChange={(event) => setForm({ ...form, referrerScope: event.target.value as Scope })} />
            <p className="text-xs text-[#4A5A52]">{w('ops.referral.referrerHint')}</p>
            {canWrite ? (
              <button type="button" className={`${buttons.primary} w-full`} disabled={busy || !settings.data} onClick={() => void save()}>{w('ops.save')}</button>
            ) : null}
          </div>
        </Panel>
      </div>
      <Panel title={w('ops.referral.signups')}>
        <DataTable
          rows={list.data?.rows ?? []}
          rowKey={(row) => row.id}
          empty={w('ops.none')}
          columns={[
            { key: 'friend', label: w('ops.promo.friend'), cell: (row) => <span className="font-semibold">{row.friend}</span> },
            { key: 'referrer', label: w('ops.promo.referrer'), cell: (row) => row.referrer },
            { key: 'code', label: w('ops.promo.code'), cell: (row) => <span dir="ltr" className="text-[#4A5A52]">{row.code}</span> },
            { key: 'joined', label: w('ops.promo.joined'), cell: (row) => dayWord(row.joinedAt) },
            { key: 'friendSaved', label: w('ops.referral.friendColumn'), cell: (row) => <Used at={row.friendAppliedAt} amount={row.friendAmount} /> },
            { key: 'referrerSaved', label: w('ops.referral.referrerColumn'), cell: (row) => <Used at={row.referrerAppliedAt} amount={row.referrerAmount} /> },
          ]}
        />
      </Panel>
    </div>
  );
}

function Used({ at, amount }: { at: string | null; amount: number | null }) {
  const { w, money, dayWord } = useWords();
  return <Badge tone={at ? 'success' : 'neutral'}>{at && amount !== null ? `${money(amount)} · ${dayWord(at)}` : w('ops.promo.notYet')}</Badge>;
}
