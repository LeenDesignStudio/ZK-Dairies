'use client';

import Link from 'next/link';
import { useState } from 'react';
import { DataTable, Notice, SelectField, TextField, Toggle, buttons } from '@/components/kit';
import { ProductDialog } from '@/components/product-dialog';
import { Panel, StatCard } from '@/components/screen';
import { rupeesToPaisa } from '@/lib/money';
import { isoDaysAgo, useAct, useCan, useLoad, useWords } from '@/lib/page';
import type { Catalog, Product } from '@/lib/products';

/** 7 December 2026 is a Monday, weekday 1. */
const weekdayIso = (weekday: number) => `2026-12-${String(6 + (weekday === 0 ? 7 : weekday)).padStart(2, '0')}`;

export default function ProductsPage() {
  const { w, lang, money, day } = useWords();
  const canWrite = useCan('inventory.write');
  const { data, error, reload } = useLoad<Catalog>('/ops/products');
  const { busy, error: failed, act } = useAct();
  const [picked, setPicked] = useState('');
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const products = data?.products ?? [];
  const current = products.find((row) => row.id === picked) ?? products[0];
  const toggle = async (product: Product, active: boolean) => {
    if (await act('PATCH', `/ops/products/${product.id}`, { active })) {
      await reload();
    }
  };
  const rules = data?.rules;
  const time = (hour: number, minute = 0) => new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 0, 1, hour, minute)));

  return (
    <div className="space-y-4">
      {canWrite ? <button type="button" className={`${buttons.primary} absolute end-8 top-8`} onClick={() => setEditing('new')}>{w('ops.prod.add')}</button> : null}
      {error || failed ? <Notice tone="danger">{error || failed}</Notice> : null}
      <div className={`grid items-start gap-4 ${canWrite ? 'xl:grid-cols-[minmax(0,1fr)_340px]' : ''}`}>
        <Panel title={w('ops.prod.products')}>
          <DataTable
            rows={products}
            rowKey={(row) => row.id}
            empty={w('ops.none')}
            selectedKey={canWrite ? current?.id : undefined}
            onSelect={canWrite ? (row) => setPicked(row.id) : undefined}
            columns={[
              { key: 'product', label: w('ops.prod.product'), cell: (row) => <span className="font-semibold">{row.name}</span> },
              { key: 'unit', label: w('ops.prod.unit'), cell: (row) => row.unit },
              {
                key: 'price',
                label: w('ops.prod.price'),
                end: true,
                cell: (row) => (
                  <>
                    {money(row.price).replace(/^PKR\s/, '')}
                    {row.nextPrice ? <span className="block text-xs text-[#7C3A06]">{w('ops.prod.next', { price: money(row.nextPrice.price).replace(/^PKR\s/, ''), date: day(row.nextPrice.from) })}</span> : null}
                  </>
                ),
              },
              { key: 'type', label: w('ops.prod.type'), cell: (row) => w(row.addon ? 'ops.prod.addon' : 'ops.prod.subscription') },
              { key: 'active', label: w('ops.active'), cell: (row) => <span className="inline-flex" onClick={(event) => event.stopPropagation()}><Toggle label={`${row.name} ${row.unit} · ${w('ops.active')}`} checked={row.active} disabled={!canWrite || busy} onChange={(active) => void toggle(row, active)} /></span> },
              ...(canWrite ? [{ key: 'edit', label: '', end: true, cell: (row: Product) => <button type="button" className={buttons.link} onClick={(event) => { event.stopPropagation(); setEditing(row); }}>{w('ops.camp.edit')}</button> }] : []),
            ]}
          />
        </Panel>
        {canWrite && current ? <PriceChange key={`${current.id}-${current.nextPrice?.id ?? ''}`} products={products} product={current} onPick={setPicked} onDone={() => void reload()} /> : null}
      </div>
      {rules ? (
        <Panel title={w('ops.prod.rules')}>
          <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label={w('ops.prod.cutoff')} value={time(Number(rules.changeCutoff.slice(0, 2)), Number(rules.changeCutoff.slice(3)))} />
            <StatCard label={w('ops.prod.run')} value={`${new Intl.DateTimeFormat(lang === 'ur' ? 'ur-PK' : 'en-GB', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${weekdayIso(rules.weekday)}T00:00:00Z`))}, ${time(rules.hour)}`} />
            <StatCard label={w('ops.prod.due')} value={w('ops.prod.dueDays')} />
            <StatCard label={w('ops.prod.reminders')} value={w('ops.prod.reminderDays', { days: rules.reminderDays.join(', ') })} />
          </div>
          <Link href="/business" className={`${buttons.link} mt-3.5 inline-block`}>{w('ops.prod.change.rules')}</Link>
        </Panel>
      ) : null}
      {editing ? (
        <ProductDialog
          product={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onDone={() => {
            setEditing(null);
            void reload();
          }}
        />
      ) : null}
    </div>
  );
}

function PriceChange({ products, product, onPick, onDone }: { products: Product[]; product: Product; onPick: (id: string) => void; onDone: () => void }) {
  const { w, money, day } = useWords();
  const { busy, error, setError, act } = useAct();
  const tomorrow = isoDaysAgo(-1);
  const [price, setPrice] = useState('');
  const [from, setFrom] = useState(tomorrow);
  const schedule = async () => {
    const paisa = rupeesToPaisa(price);
    if (paisa === null || paisa <= 0) {
      setError(w('ops.wallet.badAmount'));
      return;
    }
    if (await act('POST', `/ops/products/${product.id}/prices`, { price: paisa, effectiveFrom: from })) {
      onDone();
    }
  };
  const next = product.nextPrice;
  return (
    <Panel title={w('ops.prod.change')}>
      <div className="space-y-4">
        <SelectField label={w('ops.prod.product')} value={product.id} onChange={(event) => onPick(event.target.value)} options={products.map((row) => ({ value: row.id, label: `${row.name} · ${row.unit}` }))} />
        {next ? (
          <div className="rounded-xl bg-[#FEF3C7] p-3 text-sm text-[#7C3A06]">
            <p className="font-semibold">{w('ops.prod.next', { price: money(next.price), date: day(next.from) })}</p>
            <button type="button" className={`${buttons.dangerLink} mt-1`} disabled={busy} onClick={() => void act('DELETE', `/ops/products/${product.id}/prices/${next.id}`).then((done) => done && onDone())}>{w('ops.prod.cancelNext')}</button>
          </div>
        ) : null}
        <TextField label={w('ops.prod.newPrice')} inputMode="decimal" placeholder={money(product.price).replace(/^PKR\s/, '')} value={price} onChange={(event) => setPrice(event.target.value)} />
        <TextField label={w('ops.prod.from')} type="date" min={tomorrow} value={from} hint={w('ops.prod.note')} onChange={(event) => setFrom(event.target.value)} />
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <button type="button" className={`${buttons.primary} w-full`} disabled={busy || !price.trim() || !from} onClick={() => void schedule()}>{w('ops.prod.schedule')}</button>
      </div>
    </Panel>
  );
}
