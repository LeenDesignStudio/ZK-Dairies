'use client';

import { formatPaisa } from '@zk/shared';
import { Calendar, Clock, Plus } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { rupeesToPaisa } from '@/lib/money';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

const box = 'h-10 w-full rounded-xl border border-[#E2E9E5] bg-white px-3 text-sm text-[#0E2218]';
const panel = 'rounded-2xl border border-[#E2E9E5] bg-white p-5';

type Product = { id: string; name: string; unit: string; price: number; active: boolean; addon: boolean; onHand: number };
type Rules = { changeCutoff: string; weekday: number; hour: number; reminderDays: number[] };

export default function ProductsPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const money = (paisa: number) => formatPaisa(paisa, locale === 'ur' ? 'ur' : 'en');
  const canWrite = session?.user.permissions.includes('inventory.write') ?? false;
  const [products, setProducts] = useState<Product[]>([]);
  const [rules, setRules] = useState<Rules | null>(null);
  const [selected, setSelected] = useState('');
  const [nextPrice, setNextPrice] = useState('');
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('');
  const [price, setPrice] = useState('');
  const [addon, setAddon] = useState(false);
  const [stockOpen, setStockOpen] = useState(false);
  const [qty, setQty] = useState('1');
  const [expiry, setExpiry] = useState('');
  const [error, setError] = useState('');

  async function load(): Promise<void> {
    const response = await call('/ops/products');
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok || !isCatalog(body)) {
      setError(messageFrom(locale, body));
      return;
    }
    setError('');
    setProducts([...body.products].sort((left, right) => left.name.localeCompare(right.name) || left.unit.localeCompare(right.unit) || left.id.localeCompare(right.id)));
    setRules(body.rules);
    setSelected((current) => (body.products.some((product) => product.id === current) ? current : body.products[0]?.id ?? ''));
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
    setAddon(false);
    setAdding(false);
    await load();
  }

  async function changePrice(): Promise<void> {
    const paisa = rupeesToPaisa(nextPrice);
    if (selected.length === 0 || paisa === null || paisa < 1) {
      return;
    }
    const response = await call(`/ops/products/${selected}`, { method: 'PATCH', body: JSON.stringify({ price: paisa }) });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, body));
      return;
    }
    setNextPrice('');
    await load();
  }

  async function toggle(product: Product): Promise<void> {
    const response = await call(`/ops/products/${product.id}`, { method: 'PATCH', body: JSON.stringify({ active: !product.active }) });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, body));
      return;
    }
    await load();
  }

  async function receive(): Promise<void> {
    const count = Number(qty);
    const response = await call(`/ops/products/${selected}/stock`, { method: 'POST', body: JSON.stringify({ qty: count, expiry }) });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, body));
      return;
    }
    setQty('1');
    setExpiry('');
    setStockOpen(false);
    await load();
  }

  const paisa = rupeesToPaisa(price);
  const nextPaisa = rupeesToPaisa(nextPrice);
  const chosen = products.find((product) => product.id === selected) ?? null;

  return (
    <div>
      {canWrite ? (
        <Button className="absolute end-8 top-8" onClick={() => setAdding((open) => !open)}>
          <Plus className="size-4" />
          {t('admin.ops.addProduct')}
        </Button>
      ) : null}
      {error ? <p className="mb-3 text-sm text-destructive">{error}</p> : null}
      {adding && canWrite ? (
        <section className={`${panel} mb-4 grid gap-2 sm:grid-cols-2`}>
          <input className={box} value={name} onChange={(event) => setName(event.target.value)} placeholder={t('admin.ops.product')} />
          <input className={box} value={unit} onChange={(event) => setUnit(event.target.value)} placeholder={t('admin.ops.unit')} />
          <input className={box} value={price} onChange={(event) => setPrice(event.target.value)} placeholder={t('admin.ops.price')} />
          <label className="flex items-center gap-2 text-sm text-[#0E2218]">
            <input type="checkbox" checked={addon} onChange={(event) => setAddon(event.target.checked)} />
            {t('admin.ops.addon')}
          </label>
          <Button className="sm:col-span-2 sm:justify-self-start" disabled={name.trim().length === 0 || unit.trim().length === 0 || paisa === null || paisa < 1} onClick={() => void save()}>
            {t('admin.ops.save')}
          </Button>
        </section>
      ) : null}
      <div className="grid gap-4 min-[720px]:grid-cols-[minmax(0,1fr)_17rem]">
        <section className={panel}>
          <h2 className="mb-3 text-base font-semibold text-[#0E2218]">{t('admin.ops.products')}</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead>
                <tr className="border-b border-[#E2E9E5] text-xs text-[#4A5A52]">
                  <th className="py-2 pe-3 font-medium">{t('admin.ops.product')}</th>
                  <th className="py-2 pe-3 font-medium">{t('admin.ops.unit')}</th>
                  <th className="py-2 pe-3 font-medium">{t('admin.ops.priceColumn')}</th>
                  <th className="py-2 pe-3 font-medium">{t('admin.ops.type')}</th>
                  <th className="py-2 font-medium">{t('admin.ops.active')}</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.id} className={`border-b border-[#E2E9E5] ${selected === product.id ? 'bg-[#EAF5EE]' : ''}`}>
                    <td className="py-3 pe-3">
                      <button type="button" className="font-medium text-[#0E2218]" onClick={() => setSelected(product.id)}>{product.name}</button>
                    </td>
                    <td className="py-3 pe-3 text-[#4A5A52]">{product.unit}</td>
                    <td className="py-3 pe-3">{money(product.price)}</td>
                    <td className="py-3 pe-3">{product.addon ? t('admin.ops.addon') : t('admin.ops.subscription')}</td>
                    <td className="py-3">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={product.active}
                        aria-label={t('admin.ops.active')}
                        disabled={!canWrite}
                        className={`relative h-6 w-11 rounded-full ${product.active ? 'bg-[#00803A]' : 'bg-[#E2E9E5]'}`}
                        onClick={() => void toggle(product)}
                      >
                        <span className={`absolute top-0.5 size-5 rounded-full bg-white ${product.active ? 'end-0.5' : 'start-0.5'}`} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className={panel}>
          <h2 className="text-base font-semibold text-[#0E2218]">{t('admin.ops.priceChange')}</h2>
          <label className="mt-4 block text-xs text-[#4A5A52]" htmlFor="price-product">{t('admin.ops.product')}</label>
          <select id="price-product" className={`${box} mt-1`} value={selected} onChange={(event) => setSelected(event.target.value)}>
            {products.map((product) => (
              <option key={product.id} value={product.id}>{product.name} · {product.unit}</option>
            ))}
          </select>
          <label className="mt-3 block text-xs text-[#4A5A52]" htmlFor="next-price">{t('admin.ops.newPrice')}</label>
          <input id="next-price" className={`${box} mt-1`} value={nextPrice} onChange={(event) => setNextPrice(event.target.value)} placeholder={chosen ? money(chosen.price) : ''} />
          <Button className="mt-4 w-full" disabled={!canWrite || selected.length === 0 || nextPaisa === null || nextPaisa < 1} onClick={() => void changePrice()}>
            {t('admin.ops.savePrice')}
          </Button>
        </section>
      </div>
      {rules ? (
        <section className={`${panel} mt-4`}>
          <h2 className="mb-3 text-base font-semibold text-[#0E2218]">{t('admin.ops.cutoffBilling')}</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t('admin.ops.changeCutoff')} value={clockLabel(rules.changeCutoff, locale)} icon={<Clock className="size-4 text-[#4A5A52]" />} />
            <Field label={t('admin.ops.invoiceRun')} value={runLabel(rules.weekday, rules.hour, locale)} icon={<Calendar className="size-4 text-[#4A5A52]" />} />
            <Field label={t('admin.ops.reminders')} value={`${t('admin.ops.day')} ${rules.reminderDays.join(', ')}`} />
          </div>
        </section>
      ) : null}
      {canWrite && selected.length > 0 ? (
        <div className="mt-4">
          <Button variant="outline" onClick={() => setStockOpen((open) => !open)}>{t('admin.ops.stock')}</Button>
          {stockOpen ? (
            <div className="mt-3 grid max-w-md gap-2">
              <p className="text-sm text-[#4A5A52]">{chosen ? `${chosen.name} · ${chosen.unit}` : ''} · {t('admin.ops.stock')} {chosen?.onHand ?? 0}</p>
              <input className={box} value={qty} onChange={(event) => setQty(event.target.value)} placeholder={t('admin.ops.stock')} />
              <input className={box} value={expiry} onChange={(event) => setExpiry(event.target.value)} placeholder={t('admin.ops.expiry')} />
              <Button className="justify-self-start" disabled={!/^\d{4}-\d{2}-\d{2}$/.test(expiry) || !Number.isInteger(Number(qty)) || Number(qty) < 1} onClick={() => void receive()}>
                {t('admin.ops.save')}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function Field({ label, value, icon }: { label: string; value: string; icon?: ReactNode }) {
  return (
    <label className="block text-xs text-[#4A5A52]">
      {label}
      <span className="mt-1 flex h-10 items-center justify-between rounded-xl border border-[#E2E9E5] bg-white px-3 text-sm text-[#0E2218]">
        {value}
        {icon}
      </span>
    </label>
  );
}

function isCatalog(body: unknown): body is { products: Product[]; rules: Rules } {
  if (!body || typeof body !== 'object') {
    return false;
  }
  const catalog = body as { products?: unknown; rules?: unknown };
  return Array.isArray(catalog.products) && catalog.rules !== null && typeof catalog.rules === 'object';
}

function clockLabel(value: string, locale: string): string {
  const [hour, minute] = value.split(':').map(Number);
  if (hour === undefined || minute === undefined || Number.isNaN(hour) || Number.isNaN(minute)) {
    return value;
  }
  return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(2026, 0, 4, hour, minute)));
}

function runLabel(weekday: number, hour: number, locale: string): string {
  const date = new Date(Date.UTC(2026, 0, 4 + weekday, hour, 0));
  const day = new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', { weekday: 'long', timeZone: 'UTC' }).format(date);
  const time = new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'UTC',
  }).format(date);
  return `${day}, ${time}`;
}
