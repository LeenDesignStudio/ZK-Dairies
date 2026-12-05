'use client';

import type { MessageKey } from '@zk/i18n';
import { useEffect, useState, type DragEvent } from 'react';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

type Card = {
  id: string;
  zoneId: string;
  customer: string;
  address: string;
  qty: number;
  unit: string;
  product: string;
  status: string;
  riderId: string | null;
};

type Board = {
  date: string;
  slot: 'MORNING' | 'EVENING';
  totals: { productId: string; name: string; unit: string; qty: number }[];
  zones: {
    id: string;
    name: string;
    unassigned: Card[];
    riders: { id: string; name: string; phone: string; pouches: number; deliveries: Card[] }[];
  }[];
  routes: {
    id: string;
    riderName: string;
    totalQty: number;
    stops: {
      id: string;
      position: number;
      customer: string;
      address: string;
      qty: number;
      unit: string;
      status: string;
      reason: string | null;
    }[];
  }[];
};

export default function DispatchPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const canWrite = session?.user.permissions.includes('deliveries.write') ?? false;
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState('');
  const [date, setDate] = useState('');
  const [slot, setSlot] = useState<'MORNING' | 'EVENING'>('MORNING');
  const [reload, setReload] = useState(0);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams({ slot });
    if (date) {
      params.set('date', date);
    }
    void (async () => {
      const response = await call(`/dispatch?${params.toString()}`);
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || !isBoard(body)) {
        setError(messageFrom(locale, body));
        return;
      }
      setError('');
      setBoard(body);
      setDate((current) => current || body.date);
    })();
  }, [call, date, locale, slot, reload]);

  async function run(path: '/dispatch/auto' | '/dispatch/routes'): Promise<void> {
    if (!board) {
      return;
    }
    setBusy(true);
    const response = await call(path, { method: 'POST', body: JSON.stringify({ date: board.date, slot: board.slot }) });
    setBusy(false);
    if (!response.ok) {
      setError(messageFrom(locale, await response.json().catch(() => null)));
      return;
    }
    setReload((current) => current + 1);
  }

  async function assign(id: string, riderId: string | null): Promise<void> {
    const response = await call(`/deliveries/${id}`, { method: 'PATCH', body: JSON.stringify({ riderId }) });
    if (!response.ok) {
      setError(messageFrom(locale, await response.json().catch(() => null)));
      return;
    }
    setReload((current) => current + 1);
  }

  async function mark(stopId: string, status: 'DELIVERED' | 'FAILED'): Promise<void> {
    const response = await call(`/dispatch/stops/${stopId}`, {
      method: 'POST',
      body: JSON.stringify({ status, reason: reasons[stopId] ?? null }),
    });
    if (!response.ok) {
      setError(messageFrom(locale, await response.json().catch(() => null)));
      return;
    }
    setReload((current) => current + 1);
  }

  async function openPdf(routeId: string): Promise<void> {
    const response = await call(`/dispatch/manifests/${routeId}/pdf`);
    if (!response.ok) {
      setError(messageFrom(locale, await response.json().catch(() => null)));
      return;
    }
    const url = URL.createObjectURL(await response.blob());
    window.open(url, '_blank', 'noopener');
  }

  function dropOn(event: DragEvent<HTMLElement>, riderId: string | null): void {
    event.preventDefault();
    const id = event.dataTransfer.getData('text/plain');
    if (id && canWrite) {
      void assign(id, riderId);
    }
  }

  const pouchCount = board?.totals.reduce((sum, row) => sum + row.qty, 0) ?? 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t('admin.section.dispatch')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('admin.dispatch.subtitle')}</p>
        </div>
        {canWrite ? (
          <div className="flex gap-2">
            <Button variant="outline" disabled={busy || !board} onClick={() => void run('/dispatch/auto')}>
              {t('admin.dispatch.auto')}
            </Button>
            <Button disabled={busy || !board} onClick={() => void run('/dispatch/routes')}>
              {t('admin.dispatch.build')}
            </Button>
          </div>
        ) : null}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-sm">
          {t('admin.dispatch.date')}
          <input className="h-9 rounded-md border bg-background px-3" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </label>
        <div className="flex rounded-md border p-0.5">
          {(['MORNING', 'EVENING'] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setSlot(value)}
              className={`rounded px-3 py-1.5 text-sm ${slot === value ? 'bg-primary text-primary-foreground' : ''}`}
            >
              {t(value === 'MORNING' ? 'admin.deliveries.morning' : 'admin.deliveries.evening')}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        {(board?.totals ?? []).map((row) => (
          <div key={row.productId} className="min-w-36 rounded-lg border bg-card px-4 py-3">
            <p className="text-2xl font-semibold">{row.qty}</p>
            <p className="text-sm">{row.name}</p>
            <p className="text-xs text-muted-foreground">{row.unit}</p>
          </div>
        ))}
        <div className="min-w-36 rounded-lg border bg-card px-4 py-3">
          <p className="text-2xl font-semibold">{pouchCount}</p>
          <p className="text-sm">{t('admin.dispatch.pouches')}</p>
        </div>
      </div>
      {(board?.zones.length ?? 0) === 0 ? <p className="text-sm text-muted-foreground">{t('admin.dispatch.empty')}</p> : null}
      <div className="flex flex-col gap-6">
        {(board?.zones ?? []).map((zone) => (
          <section key={zone.id} className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">{zone.name}</h2>
            <div className="grid gap-3 lg:grid-cols-[16rem_1fr]">
              <DropColumn
                title={t('admin.dispatch.unassigned')}
                cards={zone.unassigned}
                canWrite={canWrite}
                onDrop={(event) => dropOn(event, null)}
              />
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {zone.riders.map((rider) => (
                  <DropColumn
                    key={rider.id}
                    title={`${rider.name} · ${rider.pouches}`}
                    cards={rider.deliveries}
                    canWrite={canWrite}
                    onDrop={(event) => dropOn(event, rider.id)}
                  />
                ))}
              </div>
            </div>
          </section>
        ))}
      </div>
      {(board?.routes.length ?? 0) > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{t('admin.dispatch.routes')}</h2>
          {board?.routes.map((route) => (
            <article key={route.id} className="rounded-lg border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">
                  {route.riderName} · {route.totalQty} {t('admin.dispatch.pouches')}
                </p>
                <Button variant="outline" size="sm" onClick={() => void openPdf(route.id)}>
                  {t('admin.dispatch.print')}
                </Button>
              </div>
              <ol className="mt-3 flex flex-col gap-2">
                {route.stops.map((stop) => (
                  <li key={stop.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-sm">
                    <span>
                      {stop.position}. {stop.customer} — {stop.address} · {stop.qty} {stop.unit} · {t(statusKey(stop.status))}
                      {stop.reason ? ` (${stop.reason})` : ''}
                    </span>
                    {canWrite && stop.status === 'OUT' ? (
                      <span className="flex flex-wrap items-center gap-2">
                        <Button size="sm" variant="outline" onClick={() => void mark(stop.id, 'DELIVERED')}>
                          {t('admin.dispatch.delivered')}
                        </Button>
                        <input
                          className="h-8 w-40 rounded-md border bg-background px-2 text-sm"
                          placeholder={t('admin.dispatch.reason')}
                          value={reasons[stop.id] ?? ''}
                          onChange={(event) => setReasons((current) => ({ ...current, [stop.id]: event.target.value }))}
                        />
                        <Button size="sm" variant="outline" onClick={() => void mark(stop.id, 'FAILED')}>
                          {t('admin.dispatch.failed')}
                        </Button>
                      </span>
                    ) : null}
                  </li>
                ))}
              </ol>
            </article>
          ))}
        </section>
      ) : null}
    </div>
  );
}

function DropColumn({
  title,
  cards,
  canWrite,
  onDrop,
}: {
  title: string;
  cards: Card[];
  canWrite: boolean;
  onDrop: (event: DragEvent<HTMLElement>) => void;
}) {
  return (
    <section
      aria-label={title}
      className="min-h-32 rounded-lg border bg-muted/30 p-3"
      onDragOver={(event) => event.preventDefault()}
      onDrop={onDrop}
    >
      <p className="mb-2 text-sm font-medium">{title}</p>
      <div className="flex flex-col gap-2">
        {cards.map((card) => (
          <article
            key={card.id}
            aria-label={card.customer}
            draggable={canWrite && card.status === 'SCHEDULED'}
            onDragStart={(event) => {
              event.dataTransfer.setData('text/plain', card.id);
              event.dataTransfer.effectAllowed = 'move';
            }}
            className="rounded-md border bg-card px-3 py-2 text-sm"
          >
            <p className="font-medium">{card.customer}</p>
            <p className="text-muted-foreground">{card.address}</p>
            <p>
              {card.qty} {card.unit} {card.product}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}

function statusKey(status: string): MessageKey {
  const keys: Record<string, MessageKey> = {
    SCHEDULED: 'admin.delivery.scheduled',
    OUT: 'admin.delivery.out',
    DELIVERED: 'admin.delivery.delivered',
    FAILED: 'admin.delivery.failed',
    MISSED: 'admin.delivery.missed',
    SKIPPED: 'admin.delivery.skipped',
  };
  return keys[status] ?? 'admin.delivery.scheduled';
}

function isBoard(value: unknown): value is Board {
  return typeof value === 'object' && value !== null && 'zones' in value && 'totals' in value && 'routes' in value;
}
