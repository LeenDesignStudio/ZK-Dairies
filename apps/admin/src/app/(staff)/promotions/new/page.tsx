'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Facts, Labeled, Notice, Segmented, SelectField, TextField, Toggle, buttons } from '@/components/kit';
import { PromoHeader } from '@/components/promo-header';
import { Panel } from '@/components/screen';
import { rupeesToPaisa } from '@/lib/money';
import { useAct, useLoad, useWords } from '@/lib/page';

type Zone = { id: string; name: string };
type Kind = 'PERCENT' | 'FIXED';

const positive = (text: string) => (/^\d+$/.test(text.trim()) && Number(text) > 0 ? Number(text) : null);

export default function NewPromoPage() {
  const { w, money, day } = useWords();
  const router = useRouter();
  const zones = useLoad<Zone[]>('/promos/zones');
  const { busy, error, setError, act } = useAct();
  const [code, setCode] = useState('');
  const [kind, setKind] = useState<Kind>('PERCENT');
  const [value, setValue] = useState('');
  const [maximum, setMaximum] = useState('');
  const [minimum, setMinimum] = useState('');
  const [uses, setUses] = useState('1');
  const [total, setTotal] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [area, setArea] = useState('');
  const [first, setFirst] = useState(false);

  const amount = kind === 'PERCENT' ? positive(value) : rupeesToPaisa(value);
  const maxCredit = maximum.trim() ? rupeesToPaisa(maximum) : null;
  const minTopUp = minimum.trim() ? rupeesToPaisa(minimum) : 0;
  const perUserLimit = positive(uses);
  const totalLimit = total.trim() ? positive(total) : null;
  const perUse = kind === 'FIXED' ? amount : maxCredit;
  const cost = totalLimit && perUse ? totalLimit * perUse : null;
  const valid =
    /^[A-Z0-9]{3,20}$/.test(code) &&
    amount !== null && amount > 0 && (kind === 'FIXED' || amount <= 100) &&
    (maximum.trim() === '' || (maxCredit !== null && maxCredit > 0)) &&
    minTopUp !== null && minTopUp >= 0 &&
    perUserLimit !== null &&
    (total.trim() === '' || totalLimit !== null) &&
    (!from || !to || from <= to);

  const create = async () => {
    if (!valid) {
      setError(w('ops.promo.check'));
      return;
    }
    const saved = await act('POST', '/promos', {
      code,
      kind,
      amount,
      minTopUp,
      perUserLimit,
      totalLimit,
      firstTopUpOnly: first,
      ...(kind === 'PERCENT' ? { maxCredit } : {}),
      ...(area ? { zoneIds: [area] } : {}),
      // A code runs from the start of its first day to the end of its last day, in Pakistan.
      ...(from ? { startsAt: `${from}T00:00:00+05:00` } : {}),
      ...(to ? { endsAt: `${to}T23:59:59+05:00` } : {}),
    });
    if (saved) {
      router.push('/promotions');
    }
  };

  const offer = amount ? w(`ops.promo.offer.${kind}`, { amount: kind === 'PERCENT' ? amount : money(amount) }) : '—';
  const period = [from ? day(from) : '', to ? day(to) : ''].filter(Boolean).join(' – ');
  return (
    <div className="space-y-5">
      <PromoHeader active="/promotions/new">
        <Link href="/promotions" className={buttons.secondary}>{w('ops.cancel')}</Link>
        <button type="button" className={buttons.primary} disabled={busy} onClick={() => void create()}>{w('ops.promo.create')}</button>
      </PromoHeader>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Panel title={w('ops.promo.details')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label={w('ops.promo.code')} dir="ltr" maxLength={20} value={code} onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
            <Labeled label={w('ops.promo.type')}>
              <Segmented<Kind> options={[{ value: 'PERCENT', label: w('ops.promo.percent') }, { value: 'FIXED', label: w('ops.promo.fixed') }]} value={kind} onChange={setKind} />
            </Labeled>
            <TextField label={w(kind === 'PERCENT' ? 'ops.promo.valuePercent' : 'ops.promo.valuePkr')} inputMode="decimal" value={value} onChange={(event) => setValue(event.target.value)} />
            <TextField label={w('ops.promo.maxCredit')} inputMode="decimal" disabled={kind === 'FIXED'} value={kind === 'FIXED' ? '' : maximum} onChange={(event) => setMaximum(event.target.value)} />
            <TextField label={w('ops.promo.minTopUp')} inputMode="decimal" value={minimum} onChange={(event) => setMinimum(event.target.value)} />
            <TextField label={w('ops.promo.uses')} inputMode="numeric" value={uses} onChange={(event) => setUses(event.target.value)} />
            <TextField label={w('ops.promo.total')} inputMode="numeric" value={total} onChange={(event) => setTotal(event.target.value)} />
            <SelectField label={w('ops.promo.area')} value={area} onChange={(event) => setArea(event.target.value)} options={[{ value: '', label: w('ops.promo.allAreas') }, ...(zones.data ?? []).map((zone) => ({ value: zone.id, label: zone.name }))]} />
            <TextField label={w('ops.promo.from')} type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
            <TextField label={w('ops.promo.to')} type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-[#E2E9E5] pt-4">
            <span className="text-sm font-semibold text-[#0E2218]">{w('ops.promo.rule.first')}</span>
            <Toggle label={w('ops.promo.rule.first')} checked={first} onChange={setFirst} />
          </div>
        </Panel>
        <Panel title={w('ops.promo.preview')}>
          <div className="rounded-xl border border-dashed border-[#00803A] bg-[#EAF5EE] p-4">
            <p className="text-lg font-bold text-[#0A4026]" dir="ltr">{code || '—'}</p>
            <p className="mt-1 text-sm text-[#0E2218]">{offer}</p>
            {minTopUp ? <p className="mt-0.5 text-sm text-[#4A5A52]">{w('ops.promo.rule.min', { amount: money(minTopUp) })}</p> : null}
            {period ? <p className="mt-0.5 text-sm text-[#4A5A52]">{period}</p> : null}
          </div>
          <div className="mt-4">
            <Facts
              rows={[
                { label: w('ops.promo.cost'), value: cost ? w('ops.promo.upTo', { amount: money(cost) }) : w('ops.promo.noLimit') },
                { label: w('ops.promo.fraud'), value: w('ops.promo.on') },
              ]}
            />
          </div>
        </Panel>
      </div>
    </div>
  );
}
