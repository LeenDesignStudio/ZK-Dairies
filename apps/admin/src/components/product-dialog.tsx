'use client';

import { useState } from 'react';
import { Dialog } from '@/components/dialog';
import { Labeled, Notice, Segmented, SelectField, TextField, Toggle, buttons } from '@/components/kit';
import { rupeesToPaisa } from '@/lib/money';
import { useAct, useWords } from '@/lib/page';
import type { Category, Product } from '@/lib/products';

const CATEGORIES: Category[] = ['MILK', 'YOGURT', 'BUTTER_GHEE', 'OTHER'];

/** Adds a product, or changes one. The price of a saved product only changes through a dated price change. */
export function ProductDialog({ product, addon = false, onClose, onDone }: { product: Product | null; addon?: boolean; onClose: () => void; onDone: () => void }) {
  const { w } = useWords();
  const { busy, error, setError, act } = useAct();
  const [name, setName] = useState(product?.name ?? '');
  const [unit, setUnit] = useState(product?.unit ?? '');
  const [price, setPrice] = useState('');
  const [kind, setKind] = useState<'plan' | 'addon'>((product?.addon ?? addon) ? 'addon' : 'plan');
  const [category, setCategory] = useState<Category>(product?.category ?? 'OTHER');
  const [reorder, setReorder] = useState(String(product?.reorderAt ?? 0));
  const [inApp, setInApp] = useState(product?.inApp ?? true);
  const save = async () => {
    const paisa = rupeesToPaisa(price);
    if (!product && (paisa === null || paisa <= 0)) {
      setError(w('ops.wallet.badAmount'));
      return;
    }
    const body = { name: name.trim(), unit: unit.trim(), addon: kind === 'addon', category, reorderAt: Number(reorder) || 0, inApp, ...(product ? {} : { price: paisa }) };
    if (await act(product ? 'PATCH' : 'POST', product ? `/ops/products/${product.id}` : '/ops/products', body)) {
      onDone();
    }
  };
  return (
    <Dialog
      title={w(product ? 'ops.prod.edit' : 'ops.prod.add')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={buttons.secondary} onClick={onClose}>{w('ops.cancel')}</button>
          <button type="button" className={buttons.primary} disabled={busy || !name.trim() || !unit.trim()} onClick={() => void save()}>{w('ops.save')}</button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <TextField label={w('ops.name')} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
        <TextField label={w('ops.prod.unit')} maxLength={20} value={unit} onChange={(event) => setUnit(event.target.value)} />
        {product ? null : <TextField label={w('ops.prod.price')} inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} />}
        <SelectField label={w('ops.prod.category')} value={category} onChange={(event) => setCategory(event.target.value as Category)} options={CATEGORIES.map((value) => ({ value, label: w(`ops.prod.cat.${value}`) }))} />
        <TextField label={w('ops.prod.reorder')} type="number" min={0} value={reorder} onChange={(event) => setReorder(event.target.value)} />
      </div>
      <Labeled label={w('ops.prod.type')}>
        <Segmented<'plan' | 'addon'> options={[{ value: 'plan', label: w('ops.prod.subscription') }, { value: 'addon', label: w('ops.prod.addon') }]} value={kind} onChange={setKind} />
      </Labeled>
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-[#0E2218]">{w('ops.prod.inApp')}</span>
        <Toggle label={w('ops.prod.inApp')} checked={inApp} onChange={setInApp} />
      </div>
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </Dialog>
  );
}
