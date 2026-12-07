'use client';

import { formatPaisa } from '@zk/shared';
import { Stack } from '@zk/ui';
import { useEffect, useState } from 'react';
import { PageHeader, Panel } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { rupeesToPaisa } from '@/lib/money';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

const box = 'h-10 w-full rounded-xl border border-[#E4E7EE] bg-white px-3 text-sm';

type Product = { id: string; name: string; unit: string; price: number; active: boolean; addon: boolean; onHand: number };

export default function ProductsPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const money = (paisa: number) => formatPaisa(paisa, locale === 'ur' ? 'ur' : 'en');
  const canWrite = session?.user.permissions.includes('inventory.write') ?? false;
  const [products, setProducts] = useState<Product[]>([]);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('');
  const [price, setPrice] = useState('');
  const [addon, setAddon] = useState(true);
  const [stockId, setStockId] = useState('');
  const [qty, setQty] = useState('1');
  const [expiry, setExpiry] = useState('');
  const [error, setError] = useState('');

  async function load(): Promise<void> {
    const response = await call('/ops/products');
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(body)) {
      setError(messageFrom(locale, body));
      return;
    }
    setError('');
    setProducts(body as Product[]);
  }

  useEffect(() => {
    void load();
  }, []);

  async function save(): Promise<void> {
    const paisa = rupeesToPaisa(price);
    if (paisa === null || paisa < 1) {
      return;
    }
    const response = await call('/ops/products', { method: 'POST', body: JSON.stringify({ name, unit, price: paisa, addon }) });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, body));
      return;
    }
    setName('');
    setUnit('');
    setPrice('');
    await load();
  }

  async function receive(): Promise<void> {
    const count = Number(qty);
    const response = await call(`/ops/products/${stockId}/stock`, { method: 'POST', body: JSON.stringify({ qty: count, expiry }) });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, body));
      return;
    }
    await load();
  }

  const paisa = rupeesToPaisa(price);

  return (
    <Stack>
      <PageHeader title={t('admin.nav.products')} />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {products.map((product) => (
        <Panel key={product.id} title={`${product.name} ${product.unit}`}>
          <p className="text-sm">{money(product.price)} · {t('admin.ops.stock')} {product.onHand}{product.addon ? ` · ${t('admin.ops.addon')}` : ''}</p>
          {canWrite ? <Button className="mt-2" variant="outline" onClick={() => setStockId(product.id)}>{t('admin.ops.stock')}</Button> : null}
        </Panel>
      ))}
      {canWrite && stockId.length > 0 ? (
        <div className="grid max-w-md gap-2">
          <input className={box} value={qty} onChange={(event) => setQty(event.target.value)} placeholder={t('admin.ops.stock')} />
          <input className={box} value={expiry} onChange={(event) => setExpiry(event.target.value)} placeholder={t('admin.ops.expiry')} />
          <Button disabled={!/^\d{4}-\d{2}-\d{2}$/.test(expiry) || !Number.isInteger(Number(qty)) || Number(qty) < 1} onClick={() => void receive()}>{t('admin.ops.save')}</Button>
        </div>
      ) : null}
      {canWrite ? (
        <div className="grid max-w-md gap-2">
          <input className={box} value={name} onChange={(event) => setName(event.target.value)} placeholder={t('admin.ops.product')} />
          <input className={box} value={unit} onChange={(event) => setUnit(event.target.value)} placeholder={t('admin.ops.product')} />
          <input className={box} value={price} onChange={(event) => setPrice(event.target.value)} placeholder={t('admin.ops.price')} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={addon} onChange={(event) => setAddon(event.target.checked)} />{t('admin.ops.addon')}</label>
          <Button disabled={name.trim().length === 0 || unit.trim().length === 0 || paisa === null || paisa < 1} onClick={() => void save()}>{t('admin.ops.save')}</Button>
        </div>
      ) : null}
    </Stack>
  );
}
