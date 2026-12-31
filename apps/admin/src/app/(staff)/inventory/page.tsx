'use client';

import type { MessageKey } from '@zk/i18n';
import { Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { field, panel, screenLead, screenTitle } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';
import { usePaged } from '@/components/kit';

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

type Batch = {
  id: string;
  name: string;
  unit: string;
  qty: number;
  received: string;
  receivedAt?: string | null;
  expiry: string;
  source: string;
  expired: boolean;
};

type Reading = {
  id: string;
  temperature: string;
  location: string;
  recordedAt: string;
  by: string;
  alert: boolean;
};

type Movement = {
  id: string;
  type: 'IN' | 'OUT_TO_ROUTE' | 'RETURN' | 'WASTE';
  qty: number;
  at: string;
  batchId: string | null;
  product: string;
  unit: string;
  note: string | null;
  by: string | null;
};

type Board = {
  date: string;
  range: { min: number; max: number };
  expiryDays: number;
  wasteWeek: number;
  products: Product[];
  batches: Batch[];
  readings: Reading[];
  alerts: { id: string; temperature: string; location: string; recordedAt: string }[];
  movements: Movement[];
};

type FormName = 'receive' | 'move' | 'temperature';

export default function InventoryPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const canWrite = session?.user.permissions.includes('inventory.write') ?? false;
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState('');
  const [date, setDate] = useState('');
  const [reload, setReload] = useState(0);
  const [open, setOpen] = useState<FormName | null>(null);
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
      setBoard(normalize(body));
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
    setOpen(null);
    setReload((current) => current + 1);
  }

  const count = new Intl.NumberFormat(locale === 'ur' ? 'ur-PK' : 'en-GB');
  const products = [...(board?.products ?? [])].sort((left, right) => unitRank(left.unit) - unitRank(right.unit));
  const loaded = products.reduce((sum, product) => sum + product.loadOutToday, 0);
  const latest = board?.readings[0] ?? null;

  const page = usePaged(board?.movements ?? []);
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className={screenTitle}>{t('admin.inventory.title')}</h1>
          <p className={`${screenLead} flex flex-wrap items-center gap-2`}>
            <span>{t('admin.inventory.subtitle')}</span>
            <input
              aria-label={t('admin.inventory.date')}
              className="h-8 rounded-lg border border-[#E2E9E5] bg-white px-2 text-xs text-[#0E2218]"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </p>
        </div>
        {canWrite ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" className="h-10 rounded-xl border-[#E2E9E5] bg-white" onClick={() => setOpen(open === 'temperature' ? null : 'temperature')}>
              {t('admin.inventory.logOpen')}
            </Button>
            <Button variant="outline" className="h-10 rounded-xl border-[#E2E9E5] bg-white" onClick={() => setOpen(open === 'move' ? null : 'move')}>
              {t('admin.inventory.moveOpen')}
            </Button>
            <Button className="h-10 rounded-xl" onClick={() => setOpen(open === 'receive' ? null : 'receive')}>
              <Plus aria-hidden="true" />
              {t('admin.inventory.receiveOpen')}
            </Button>
          </div>
        ) : null}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {canWrite && board && open === 'receive' ? (
        <form
          className={`grid gap-3 sm:grid-cols-2 ${panel}`}
          onSubmit={(event) => {
            event.preventDefault();
            void submit('/inventory/batches', { date, productId, qty: Number(qty), expiry, source });
          }}
        >
          <h2 className="font-medium sm:col-span-2">{t('admin.inventory.receiveOpen')}</h2>
          <ProductSelect products={board.products} value={productId} onChange={setProductId} label={t('admin.inventory.product')} />
          <Field label={t('admin.inventory.qty')} value={qty} onChange={setQty} />
          <label className="text-sm text-[#4A5A52]">
            {t('admin.inventory.expiry')}
            <input className={`mt-1 w-full ${field}`} type="date" value={expiry} onChange={(event) => setExpiry(event.target.value)} required />
          </label>
          <Field label={t('admin.inventory.source')} value={source} onChange={setSource} />
          <div>
            <Button type="submit">{t('admin.inventory.save')}</Button>
          </div>
        </form>
      ) : null}
      {canWrite && board && open === 'move' ? (
        <form
          className={`grid gap-3 sm:grid-cols-2 ${panel}`}
          onSubmit={(event) => {
            event.preventDefault();
            const kind = (event.currentTarget.elements.namedItem('kind') as HTMLSelectElement).value;
            const note = (event.currentTarget.elements.namedItem('note') as HTMLInputElement).value.trim();
            void submit('/inventory/movements', { type: kind, productId, qty: Number(moveQty), date, ...(note ? { note } : {}) });
          }}
        >
          <h2 className="font-medium sm:col-span-2">{t('admin.inventory.moveOpen')}</h2>
          <ProductSelect products={board.products} value={productId} onChange={setProductId} label={t('admin.inventory.product')} />
          <label className="text-sm text-[#4A5A52]">
            {t('admin.inventory.type')}
            <select className={`mt-1 w-full ${field}`} name="kind" defaultValue="RETURN">
              <option value="RETURN">{t('admin.inventory.return')}</option>
              <option value="WASTE">{t('admin.inventory.wasteAction')}</option>
            </select>
          </label>
          <Field label={t('admin.inventory.qty')} value={moveQty} onChange={setMoveQty} />
          <label className="text-sm text-[#4A5A52]">
            {t('desk.invy.note')}
            <input className={`mt-1 w-full ${field}`} name="note" maxLength={120} placeholder={t('desk.invy.notePlaceholder')} />
          </label>
          <div className="self-end">
            <Button type="submit">{t('admin.inventory.save')}</Button>
          </div>
        </form>
      ) : null}
      {canWrite && board && open === 'temperature' ? (
        <form
          className={`grid gap-3 sm:grid-cols-2 ${panel}`}
          onSubmit={(event) => {
            event.preventDefault();
            void submit('/inventory/temperatures', { temperature, location });
          }}
        >
          <h2 className="font-medium sm:col-span-2">{t('admin.inventory.logOpen')}</h2>
          <Field label={t('admin.inventory.temperature')} value={temperature} onChange={setTemperature} />
          <Field label={t('admin.inventory.location')} value={location} onChange={setLocation} />
          <div>
            <Button type="submit">{t('admin.inventory.log')}</Button>
          </div>
        </form>
      ) : null}
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(11rem,1fr))]">
        {products.filter((product) => product.onHand !== 0).map((product) => (
          <Metric key={product.id} label={`${prettyUnit(product.unit)} ${t('admin.inventory.onHandWord')}`} value={count.format(product.onHand)} />
        ))}
        <Metric label={t('admin.inventory.loadedToday')} value={count.format(loaded)} />
        <Metric label={t('admin.inventory.wastedWeek')} value={count.format(board?.wasteWeek ?? 0)} tone={(board?.wasteWeek ?? 0) > 0 ? 'warm' : undefined} />
        <ReadingCard
          reading={latest}
          max={board?.range.max ?? 4}
          locale={locale}
          empty={t('admin.inventory.range')}
          limit={t('admin.inventory.limit')}
          dash={t('admin.inventory.dash')}
        />
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(16rem,22rem)]">
        <section className={panel}>
          <h2 className="text-base font-semibold text-[#0E2218]">{t('admin.inventory.batches')}</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#4A5A52]">
                  <th className="pb-2 font-medium">{t('admin.inventory.batch')}</th>
                  <th className="pb-2 font-medium">{t('admin.inventory.product')}</th>
                  <th className="pb-2 font-medium">{t('admin.inventory.received')}</th>
                  <th className="pb-2 font-medium">{t('admin.inventory.qty')}</th>
                  <th className="pb-2 font-medium">{t('admin.inventory.expiry')}</th>
                  <th className="pb-2 font-medium">{t('admin.inventory.status')}</th>
                </tr>
              </thead>
              <tbody>
                {(board?.batches.length ?? 0) === 0 ? (
                  <tr>
                    <td className="py-3 text-[#4A5A52]" colSpan={6}>
                      {t('admin.inventory.emptyBatches')}
                    </td>
                  </tr>
                ) : (
                  board?.batches.map((batch) => {
                    const status = batchStatus(batch, board.date, board.expiryDays, t);
                    return (
                      <tr key={batch.id} className="border-t border-[#E2E9E5]">
                        <td className="py-3 font-medium text-[#0E2218]">{batchMark(batch.id)}</td>
                        <td className="py-3 text-[#0E2218]">
                          {prettyUnit(batch.unit)} · {batch.name}
                        </td>
                        <td className="py-3 text-[#4A5A52]">{when(batch.receivedAt ?? `${batch.received}T00:00:00.000Z`, locale, Boolean(batch.receivedAt))}</td>
                        <td className="py-3">{count.format(batch.qty)}</td>
                        <td className="py-3 text-[#4A5A52]">{dayLabel(batch.expiry, locale)}</td>
                        <td className="py-3">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${status.tone}`}>{status.label}</span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
        <section className={panel}>
          <h2 className="text-base font-semibold text-[#0E2218]">{t('admin.inventory.temperatureLog')}</h2>
          {(board?.readings.length ?? 0) === 0 ? <p className="mt-3 text-sm text-[#4A5A52]">{t('admin.inventory.emptyReadings')}</p> : null}
          <ul className="mt-2">
            {(board?.readings ?? []).map((reading) => (
              <li key={reading.id} className="flex items-start justify-between gap-3 border-t border-[#E2E9E5] py-3 first:border-t-0">
                <span>
                  <span className="block text-sm font-medium text-[#0E2218]">{reading.location || t('admin.inventory.range')}</span>
                  <span className="block text-xs text-[#4A5A52]">
                    {clock(reading.recordedAt, locale)} · {t('admin.inventory.loggedBy')} {reading.by}
                  </span>
                </span>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${readingTone(reading.temperature, board?.range.max ?? 4)}`}>{degrees(reading.temperature, locale)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <section className={panel}>
        <h2 className="text-base font-semibold text-[#0E2218]">{t('admin.inventory.movements')}</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-[#4A5A52]">
                <th className="pb-2 font-medium">{t('admin.inventory.time')}</th>
                <th className="pb-2 font-medium">{t('admin.inventory.type')}</th>
                <th className="pb-2 font-medium">{t('admin.inventory.batch')}</th>
                <th className="pb-2 font-medium">{t('admin.inventory.qty')}</th>
                <th className="pb-2 font-medium">{t('admin.inventory.by')}</th>
              </tr>
            </thead>
            <tbody>
              {(board?.movements.length ?? 0) === 0 ? (
                <tr>
                  <td className="py-3 text-[#4A5A52]" colSpan={5}>
                    {t('admin.inventory.emptyMovements')}
                  </td>
                </tr>
              ) : (
                page.shown.map((movement) => (
                  <tr key={movement.id} className="border-t border-[#E2E9E5]">
                    <td className="py-3 text-[#0E2218]">{clock(movement.at, locale)}</td>
                    <td className="py-3">{t(movementKey(movement.type))}{movement.note ? ` · ${movement.note}` : ''}</td>
                    <td className="py-3 text-[#4A5A52]">{movement.batchId ? batchMark(movement.batchId) : t('admin.inventory.dash')}</td>
                    <td className="py-3">{count.format(movement.qty)}</td>
                    <td className="py-3 text-[#4A5A52]">{movement.by ?? (movement.type === 'OUT_TO_ROUTE' ? t('desk.invy.dispatch') : t('admin.inventory.dash'))}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          {page.pager}
        </div>
      </section>
    </div>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: 'warm' }) {
  return (
    <article className="rounded-2xl border border-[#E2E9E5] bg-white px-4 py-3">
      <p className="text-sm text-[#4A5A52]">{label}</p>
      <p className={`mt-1 text-3xl font-semibold tracking-tight ${tone === 'warm' ? 'text-[#C56A1A]' : 'text-[#0E2218]'}`}>{value}</p>
    </article>
  );
}

function ReadingCard({
  reading,
  max,
  locale,
  empty,
  limit,
  dash,
}: {
  reading: Reading | null;
  max: number;
  locale: 'en' | 'ur';
  empty: string;
  limit: string;
  dash: string;
}) {
  const alert = reading?.alert ?? false;
  const shell = alert ? 'border-[#F6C7C7] bg-[#FFF5F5]' : 'border-[#E2E9E5] bg-white';
  const color = alert ? 'text-[#DC2626]' : 'text-[#16A34A]';
  return (
    <article className={`rounded-2xl border px-4 py-3 ${shell}`}>
      <p className="text-sm text-[#4A5A52]">{reading?.location || empty}</p>
      <p className={`mt-1 text-3xl font-semibold tracking-tight ${reading ? color : 'text-[#0E2218]'}`}>
        {reading ? degrees(reading.temperature, locale) : dash}
      </p>
      <p className="text-xs text-[#4A5A52]">
        {limit} {max}°C
      </p>
    </article>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="text-sm text-[#4A5A52]">
      {label}
      <input className={`mt-1 w-full ${field}`} value={value} onChange={(event) => onChange(event.target.value)} required />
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
    <label className="text-sm text-[#4A5A52]">
      {label}
      <select className={`mt-1 w-full ${field}`} value={value} onChange={(event) => onChange(event.target.value)}>
        {products.map((product) => (
          <option key={product.id} value={product.id}>
            {product.name} {prettyUnit(product.unit)}
          </option>
        ))}
      </select>
    </label>
  );
}

function batchStatus(batch: Batch, date: string, expiryDays: number, t: (key: MessageKey) => string): { label: string; tone: string } {
  if (batch.expired || batch.expiry < date) {
    return { label: t('admin.inventory.expired'), tone: 'bg-[#FEE2E2] text-[#DC2626]' };
  }
  if (batch.expiry === addDays(date, 1)) {
    return { label: t('admin.inventory.expiresTomorrow'), tone: 'bg-[#FEF3C7] text-[#B45309]' };
  }
  if (batch.expiry <= addDays(date, expiryDays)) {
    return { label: t('admin.inventory.expiresSoon'), tone: 'bg-[#FEF3C7] text-[#B45309]' };
  }
  return { label: t('admin.inventory.inStock'), tone: 'bg-[#E7F6EC] text-[#17803D]' };
}

/** Green inside the range, amber up to a degree over, red past that. */
function readingTone(value: string, max: number): string {
  const reading = Number(value);
  if (reading <= max) {
    return 'bg-[#E7F6EC] text-[#17803D]';
  }
  return reading <= max + 1 ? 'bg-[#FEF3C7] text-[#B45309]' : 'bg-[#FDE8E8] text-[#B91C1C]';
}

function movementKey(type: Movement['type']): MessageKey {
  if (type === 'IN') {
    return 'admin.inventory.received';
  }
  if (type === 'OUT_TO_ROUTE') {
    return 'admin.inventory.loadOut';
  }
  if (type === 'RETURN') {
    return 'admin.inventory.return';
  }
  return 'admin.inventory.waste';
}

function batchMark(id: string): string {
  return id.slice(-6).toUpperCase();
}

function prettyUnit(unit: string): string {
  const compact = unit.replace(/\s/g, '').toLowerCase();
  if (compact === '1l') {
    return '1 L';
  }
  if (compact === '0.5l' || compact === '500ml') {
    return '½ L';
  }
  return unit;
}

function unitRank(unit: string): number {
  const compact = unit.replace(/\s/g, '').toLowerCase();
  if (compact === '1l') {
    return 0;
  }
  if (compact === '0.5l' || compact === '500ml') {
    return 1;
  }
  return 2;
}

function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function degrees(value: string, locale: 'en' | 'ur'): string {
  const number = Number(value);
  const shown = Number.isFinite(number) ? new Intl.NumberFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', { maximumFractionDigits: 1 }).format(number) : value;
  return `${shown}°C`;
}

function clock(iso: string, locale: 'en' | 'ur'): string {
  return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', {
    hour: 'numeric',
    minute: '2-digit',
    hourCycle: 'h12',
    timeZone: 'Asia/Karachi',
  }).format(new Date(iso));
}

function dayLabel(iso: string, locale: 'en' | 'ur'): string {
  return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00.000Z`));
}

function when(iso: string, locale: 'en' | 'ur', withTime: boolean): string {
  return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    hour: withTime ? 'numeric' : undefined,
    minute: withTime ? '2-digit' : undefined,
    hourCycle: withTime ? 'h12' : undefined,
    timeZone: withTime ? 'Asia/Karachi' : 'UTC',
  }).format(new Date(iso));
}

function normalize(board: Board): Board {
  return {
    ...board,
    expiryDays: typeof board.expiryDays === 'number' ? board.expiryDays : 3,
    wasteWeek: typeof board.wasteWeek === 'number' ? board.wasteWeek : 0,
    readings: Array.isArray(board.readings) ? board.readings : [],
    movements: Array.isArray(board.movements) ? board.movements : [],
    batches: Array.isArray(board.batches) ? board.batches : [],
  };
}

function isBoard(value: unknown): value is Board {
  if (typeof value !== 'object' || value === null || !('products' in value) || !('range' in value) || !('batches' in value)) {
    return false;
  }
  const range = value.range;
  return typeof range === 'object' && range !== null && 'max' in range && 'date' in value && typeof value.date === 'string';
}
