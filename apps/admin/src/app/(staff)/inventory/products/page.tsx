'use client';

import { useState } from 'react';
import { Dialog } from '@/components/dialog';
import { InventoryHeader } from '@/components/inventory-header';
import { Badge, DataTable, Notice, TextField, Toggle, buttons } from '@/components/kit';
import { ProductDialog } from '@/components/product-dialog';
import { Panel } from '@/components/screen';
import { isoDaysAgo, useAct, useCan, useLoad, useWords } from '@/lib/page';
import type { Catalog, Product } from '@/lib/products';

export default function AddonProductsPage() {
  const { w, money, number } = useWords();
  const canWrite = useCan('inventory.write');
  const { data, error, reload } = useLoad<Catalog>('/ops/products');
  const { busy, error: failed, act } = useAct();
  const [adding, setAdding] = useState(false);
  const [stocking, setStocking] = useState<Product | null>(null);
  const show = async (product: Product, inApp: boolean) => {
    if (await act('PATCH', `/ops/products/${product.id}`, { inApp })) {
      await reload();
    }
  };
  const done = () => {
    setAdding(false);
    setStocking(null);
    void reload();
  };
  return (
    <div className="space-y-5">
      <InventoryHeader active="/inventory/products">
        {canWrite ? <button type="button" className={buttons.primary} onClick={() => setAdding(true)}>{w('ops.prod.add')}</button> : null}
      </InventoryHeader>
      {error || failed ? <Notice tone="danger">{error || failed}</Notice> : null}
      <Panel title={w('ops.prod.products')}>
        <DataTable
          rows={(data?.products ?? []).filter((row) => row.active)}
          rowKey={(row) => row.id}
          empty={w('ops.none')}
          columns={[
            { key: 'product', label: w('ops.prod.product'), cell: (row) => <span className="font-semibold">{row.name} {row.unit}</span> },
            { key: 'price', label: w('ops.prod.price').replace(/ \(PKR\)$/, ''), cell: (row) => money(row.price) },
            { key: 'stock', label: w('ops.prod.stock'), end: true, cell: (row) => number(row.onHand) },
            { key: 'reorder', label: w('ops.prod.reorder'), cell: (row) => <span className="inline-flex items-center gap-2">{number(row.reorderAt)}{row.stock === 'OK' ? null : <Badge tone={row.stock === 'OUT' ? 'danger' : 'warning'}>{w(row.stock === 'OUT' ? 'ops.prod.out' : 'ops.prod.low')}</Badge>}</span> },
            { key: 'sold', label: w('ops.prod.sold'), end: true, cell: (row) => number(row.soldThisWeek) },
            { key: 'app', label: w('ops.prod.inApp'), cell: (row) => <Toggle label={`${row.name} ${row.unit} · ${w('ops.prod.inApp')}`} checked={row.inApp} disabled={!canWrite || busy} onChange={(inApp) => void show(row, inApp)} /> },
            { key: 'add', label: '', end: true, cell: (row) => (canWrite ? <button type="button" className={`${buttons.link} whitespace-nowrap`} onClick={() => setStocking(row)}>{w('ops.prod.addStock')}</button> : null) },
          ]}
        />
      </Panel>
      {adding ? <ProductDialog product={null} addon onClose={() => setAdding(false)} onDone={done} /> : null}
      {stocking ? <AddStock product={stocking} onClose={() => setStocking(null)} onDone={done} /> : null}
    </div>
  );
}

function AddStock({ product, onClose, onDone }: { product: Product; onClose: () => void; onDone: () => void }) {
  const { w } = useWords();
  const { busy, error, act } = useAct();
  const [qty, setQty] = useState('');
  const [expiry, setExpiry] = useState('');
  const save = async () => {
    if (await act('POST', `/ops/products/${product.id}/stock`, { qty: Number(qty), expiry })) {
      onDone();
    }
  };
  return (
    <Dialog
      title={`${w('ops.prod.addStock')} · ${product.name} ${product.unit}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={buttons.secondary} onClick={onClose}>{w('ops.cancel')}</button>
          <button type="button" className={buttons.primary} disabled={busy || !(Number(qty) > 0) || !expiry} onClick={() => void save()}>{w('ops.prod.addStock')}</button>
        </>
      }
    >
      <TextField label={w('ops.prod.qty')} type="number" min={1} value={qty} onChange={(event) => setQty(event.target.value)} />
      <TextField label={w('ops.prod.expiry')} type="date" min={isoDaysAgo(0)} value={expiry} onChange={(event) => setExpiry(event.target.value)} />
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </Dialog>
  );
}
