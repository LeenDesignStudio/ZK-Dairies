'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

type Product = {
  id: string;
  name: string;
  unit: string;
  received: number;
  loadOut: number;
  returned: number;
  waste: number;
  onHand: number;
  loadOutToday: number;
};

type Board = {
  date: string;
  range: { min: number; max: number };
  expiryDays: number;
  products: Product[];
  batches: { id: string; name: string; unit: string; qty: number; expiry: string; source: string; expired: boolean }[];
  alerts: { id: string; temperature: string; location: string; recordedAt: string }[];
};

export default function InventoryPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const canWrite = session?.user.permissions.includes('inventory.write') ?? false;
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState('');
  const [date, setDate] = useState('');
  const [reload, setReload] = useState(0);
  const [productId, setProductId] = useState('');
  const [qty, setQty] = useState('10');
  const [expiry, setExpiry] = useState('');
  const [source, setSource] = useState('');
  const [moveQty, setMoveQty] = useState('1');
  const [temperature, setTemperature] = useState('');
  const [location, setLocation] = useState('');

  useEffect(() => {
    const params = new URLSearchParams();
    if (date) {
      params.set('date', date);
    }
    void (async () => {
      const response = await call(`/inventory?${params.toString()}`);
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || !isBoard(body)) {
        setError(messageFrom(locale, body));
        return;
      }
      setError('');
      setBoard(body);
      setDate((current) => current || body.date);
      setProductId((current) => current || body.products[0]?.id || '');
      setExpiry((current) => current || body.date);
    })();
  }, [call, date, locale, reload]);

  async function submit(path: string, payload: unknown): Promise<void> {
    const response = await call(path, { method: 'POST', body: JSON.stringify(payload) });
    if (!response.ok) {
      setError(messageFrom(locale, await response.json().catch(() => null)));
      return;
    }
    setError('');
    setReload((current) => current + 1);
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold">{t('admin.inventory.title')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('admin.inventory.subtitle')}</p>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <label className="flex items-center gap-2 text-sm">
        {t('admin.inventory.date')}
        <input className="h-9 rounded-md border bg-background px-3" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
      </label>
      {board ? (
        <p className="text-sm text-muted-foreground">
          {t('admin.inventory.range')} {board.range.min}–{board.range.max}°C
        </p>
      ) : null}
      {(board?.alerts.length ?? 0) > 0 ? (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
          <p className="font-medium">{t('admin.inventory.alert')}</p>
          {board?.alerts.map((alert) => (
            <p key={alert.id}>
              {alert.location}: {alert.temperature}°C
            </p>
          ))}
        </div>
      ) : null}
      <div className="flex flex-wrap gap-3">
        {(board?.products ?? []).map((product) => (
          <article key={product.id} className="min-w-44 rounded-lg border bg-card px-4 py-3">
            <p className="text-sm">{product.name}</p>
            <p className="text-xs text-muted-foreground">{product.unit}</p>
            <p className={`text-2xl font-semibold ${product.onHand < 0 ? 'text-destructive' : ''}`}>{product.onHand}</p>
            <p className="text-xs text-muted-foreground">{t('admin.inventory.onHand')}</p>
            <p className="mt-2 text-sm">
              {t('admin.inventory.loadOut')} {product.loadOutToday}
            </p>
            {product.onHand < 0 ? (
              <p className="text-xs text-destructive">
                {t('admin.inventory.short')} {product.onHand}
              </p>
            ) : null}
          </article>
        ))}
      </div>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{t('admin.inventory.nearExpiry')}</h2>
        {(board?.batches ?? []).map((batch) => (
          <p key={batch.id} className="text-sm">
            {batch.name} {batch.unit} · {batch.qty} · {batch.expiry} · {batch.source}
            {batch.expired ? ` · ${t('admin.inventory.expired')}` : ''}
          </p>
        ))}
      </section>
      {canWrite && board ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <form
            className="flex flex-col gap-2 rounded-lg border p-3"
            onSubmit={(event) => {
              event.preventDefault();
              void submit('/inventory/batches', {
                date,
                productId,
                qty: Number(qty),
                expiry,
                source,
              });
            }}
          >
            <h2 className="font-medium">{t('admin.inventory.receive')}</h2>
            <ProductSelect products={board.products} value={productId} onChange={setProductId} label={t('admin.inventory.product')} />
            <Field label={t('admin.inventory.qty')} value={qty} onChange={setQty} />
            <label className="text-sm">
              {t('admin.inventory.expiry')}
              <input className="mt-1 h-9 w-full rounded-md border bg-background px-3" type="date" value={expiry} onChange={(event) => setExpiry(event.target.value)} required />
            </label>
            <Field label={t('admin.inventory.source')} value={source} onChange={setSource} />
            <Button type="submit">{t('admin.inventory.save')}</Button>
          </form>
          <form
            className="flex flex-col gap-2 rounded-lg border p-3"
            onSubmit={(event) => {
              event.preventDefault();
              const kind = (event.currentTarget.elements.namedItem('kind') as HTMLSelectElement).value;
              void submit('/inventory/movements', { type: kind, productId, qty: Number(moveQty), date });
            }}
          >
            <h2 className="font-medium">{t('admin.inventory.return')}</h2>
            <ProductSelect products={board.products} value={productId} onChange={setProductId} label={t('admin.inventory.product')} />
            <label className="text-sm">
              {t('admin.inventory.return')}
              <select className="mt-1 h-9 w-full rounded-md border bg-background px-3" name="kind" defaultValue="RETURN">
                <option value="RETURN">{t('admin.inventory.return')}</option>
                <option value="WASTE">{t('admin.inventory.wasteAction')}</option>
              </select>
            </label>
            <Field label={t('admin.inventory.qty')} value={moveQty} onChange={setMoveQty} />
            <Button type="submit">{t('admin.inventory.save')}</Button>
          </form>
          <form
            className="flex flex-col gap-2 rounded-lg border p-3"
            onSubmit={(event) => {
              event.preventDefault();
              void submit('/inventory/temperatures', { temperature, location });
            }}
          >
            <h2 className="font-medium">{t('admin.inventory.temperature')}</h2>
            <Field label={t('admin.inventory.temperature')} value={temperature} onChange={setTemperature} />
            <Field label={t('admin.inventory.location')} value={location} onChange={setLocation} />
            <Button type="submit">{t('admin.inventory.log')}</Button>
          </form>
        </div>
      ) : null}
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="text-sm">
      {label}
      <input className="mt-1 h-9 w-full rounded-md border bg-background px-3" value={value} onChange={(event) => onChange(event.target.value)} required />
    </label>
  );
}

function ProductSelect({
  products,
  value,
  onChange,
  label,
}: {
  products: Product[];
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <label className="text-sm">
      {label}
      <select className="mt-1 h-9 w-full rounded-md border bg-background px-3" value={value} onChange={(event) => onChange(event.target.value)}>
        {products.map((product) => (
          <option key={product.id} value={product.id}>
            {product.name} {product.unit}
          </option>
        ))}
      </select>
    </label>
  );
}

function isBoard(value: unknown): value is Board {
  return typeof value === 'object' && value !== null && 'products' in value && 'alerts' in value && 'range' in value;
}
