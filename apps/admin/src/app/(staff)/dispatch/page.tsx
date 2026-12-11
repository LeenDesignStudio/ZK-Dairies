'use client';

import type { MessageKey } from '@zk/i18n';
import { MessageCircle, Printer, Route, Send } from 'lucide-react';
import { useEffect, useState, type DragEvent } from 'react';
import { screenLead, screenTitle } from '@/components/screen';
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

type Stop = {
  id: string;
  position: number;
  customer: string;
  address: string;
  qty: number;
  unit: string;
  status: string;
  reason: string | null;
};

type RouteRow = {
  id: string;
  riderName: string;
  totalQty: number;
  stops: Stop[];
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
  routes: RouteRow[];
};

type RiderCol = {
  id: string;
  name: string;
  zone: string;
  cards: Card[];
  route: RouteRow | null;
};

type Shown = {
  key: string;
  position: number;
  customer: string;
  address: string;
  qty: number;
  unit: string;
  product: string;
  card: Card | null;
  stop: Stop | null;
};

export default function DispatchPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const canWrite = session?.user.permissions.includes('deliveries.write') ?? false;
  const canStock = session?.user.permissions.includes('inventory.read') ?? false;
  const [board, setBoard] = useState<Board | null>(null);
  const [stock, setStock] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [date, setDate] = useState('');
  const [slot, setSlot] = useState<'MORNING' | 'EVENING'>('MORNING');
  const [reload, setReload] = useState(0);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<Record<string, boolean>>({});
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
      if (!canStock) {
        setStock(null);
        return;
      }
      const stockResponse = await call(`/inventory?date=${body.date}`);
      const stockBody: unknown = await stockResponse.json().catch(() => null);
      setStock(stockResponse.ok ? stockLabel(stockBody, locale) : null);
    })();
  }, [call, canStock, date, locale, slot, reload]);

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

  const count = new Intl.NumberFormat(locale === 'ur' ? 'ur-PK' : 'en-GB');
  const when = board ? longDate(board.date, locale) : '';
  const loose = board ? unassignedCards(board) : [];
  const riders = board ? riderColumns(board) : [];
  const loads = [...(board?.totals ?? [])].sort((left, right) => unitRank(left.unit) - unitRank(right.unit));

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className={screenTitle}>{t('admin.section.dispatch')}</h1>
          <p className={`${screenLead} flex flex-wrap items-center gap-2`}>
            <span>{when ? `${when} · ${t('admin.dispatch.locked')}` : t('admin.dispatch.locked')}</span>
            <input
              aria-label={t('admin.dispatch.date')}
              className="h-8 rounded-lg border border-[#E2E9E5] bg-white px-2 text-xs text-[#0E2218]"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-[#E8EEEA] p-1">
            {(['MORNING', 'EVENING'] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setSlot(value)}
                className={`rounded-lg px-4 py-1.5 text-sm ${slot === value ? 'bg-white font-medium text-[#0E2218] shadow-sm' : 'text-[#4A5A52]'}`}
              >
                {t(value === 'MORNING' ? 'admin.deliveries.morning' : 'admin.deliveries.evening')}
              </button>
            ))}
          </div>
          {canWrite ? (
            <>
              <Button variant="outline" className="h-10 rounded-xl border-[#E2E9E5] bg-white" disabled={busy || !board} onClick={() => void run('/dispatch/auto')}>
                {t('admin.dispatch.auto')}
              </Button>
              <Button variant="outline" className="h-10 rounded-xl border-[#E2E9E5] bg-white" disabled={busy || !board} onClick={() => void run('/dispatch/routes')}>
                <Route aria-hidden="true" />
                {t('admin.dispatch.optimise')}
              </Button>
              <Button className="h-10 rounded-xl" disabled={busy || !board} onClick={() => void run('/dispatch/routes')}>
                <Send aria-hidden="true" />
                {t('admin.dispatch.sendAll')}
              </Button>
            </>
          ) : null}
        </div>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(11.5rem,1fr))]">
        <Metric label={t('admin.nav.deliveries')} value={count.format(board ? stopCount(board) : 0)} />
        {loads.map((row) => (
          <Metric key={row.productId} label={`${prettyUnit(row.unit)} ${t('admin.dispatch.toLoad')}`} value={count.format(row.qty)} />
        ))}
        {stock !== null ? <Metric label={t('admin.dispatch.stock')} value={stock} tone="green" /> : null}
        <Metric label={t('admin.dispatch.unassigned')} value={count.format(loose.length)} tone="warm" />
      </div>
      {board && board.zones.length === 0 ? <p className="text-sm text-muted-foreground">{t('admin.dispatch.empty')}</p> : null}
      <div className="flex min-w-0 items-start gap-3 overflow-x-auto pb-2">
        <section
          aria-label={t('admin.dispatch.unassigned')}
          className="flex w-64 shrink-0 flex-col gap-3 rounded-2xl border border-[#E2E9E5] bg-white p-3"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => dropOn(event, null)}
        >
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-[#0E2218]">{t('admin.dispatch.unassigned')}</h2>
              <span className="rounded-full bg-[#F6E7D4] px-1.5 text-xs font-medium text-[#9A5B16]">{count.format(loose.length)}</span>
            </div>
            <p className="mt-1 text-xs text-[#4A5A52]">{t('admin.dispatch.drag')}</p>
          </div>
          <div className="flex max-h-[32rem] flex-col gap-2 overflow-y-auto">
            {loose.map((card) => (
              <article
                key={card.id}
                aria-label={card.customer}
                draggable={canWrite && card.status === 'SCHEDULED'}
                onDragStart={(event) => {
                  event.dataTransfer.setData('text/plain', card.id);
                  event.dataTransfer.effectAllowed = 'move';
                }}
                className="rounded-xl border border-[#E2E9E5] bg-white px-3 py-2 text-sm"
              >
                <p className="font-medium text-[#0E2218]">{card.customer}</p>
                <p className="text-xs text-[#4A5A52]">
                  {card.zone} · {card.qty} × {prettyUnit(card.unit)} · {card.product}
                </p>
              </article>
            ))}
          </div>
        </section>
        {riders.map((rider) => (
          <RiderColumn
            key={rider.id}
            rider={rider}
            canWrite={canWrite}
            busy={busy}
            expanded={open[rider.id] ?? false}
            reasons={reasons}
            t={t}
            onToggle={() => setOpen((current) => ({ ...current, [rider.id]: !current[rider.id] }))}
            onDrop={(event) => dropOn(event, rider.id)}
            onPrint={() => {
              if (rider.route) {
                void openPdf(rider.route.id);
              }
            }}
            onSend={() => void run('/dispatch/routes')}
            onMark={(stopId, status) => void mark(stopId, status)}
            onReason={(stopId, value) => setReasons((current) => ({ ...current, [stopId]: value }))}
          />
        ))}
      </div>
    </div>
  );
}

function RiderColumn({
  rider,
  canWrite,
  busy,
  expanded,
  reasons,
  t,
  onToggle,
  onDrop,
  onPrint,
  onSend,
  onMark,
  onReason,
}: {
  rider: RiderCol;
  canWrite: boolean;
  busy: boolean;
  expanded: boolean;
  reasons: Record<string, string>;
  t: (key: MessageKey) => string;
  onToggle: () => void;
  onDrop: (event: DragEvent<HTMLElement>) => void;
  onPrint: () => void;
  onSend: () => void;
  onMark: (stopId: string, status: 'DELIVERED' | 'FAILED') => void;
  onReason: (stopId: string, value: string) => void;
}) {
  const rows = shownStops(rider);
  const visible = expanded ? rows : rows.slice(0, 3);
  const parts = qtyLine(rows);
  const summary = parts ? `${rows.length} ${t('admin.dispatch.stops')} · ${parts}` : `${rows.length} ${t('admin.dispatch.stops')}`;
  return (
    <section
      aria-label={rider.name}
      className="flex w-72 shrink-0 flex-col gap-3 rounded-2xl border border-[#E2E9E5] bg-white p-3"
      onDragOver={(event) => event.preventDefault()}
      onDrop={onDrop}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-full bg-[#00803A] text-xs font-semibold text-white">{initials(rider.name)}</span>
          <span>
            <span className="block text-sm font-semibold text-[#0E2218]">{rider.name}</span>
            <span className="block text-xs text-[#4A5A52]">{rider.zone}</span>
          </span>
        </div>
        <span className={`text-xs font-medium ${rider.route ? 'text-[#00803A]' : 'text-[#4A5A52]'}`}>
          {rider.route ? t('admin.dispatch.sent') : t('admin.dispatch.draft')}
        </span>
      </div>
      <p className="text-xs text-[#4A5A52]">{summary}</p>
      <ol className="flex max-h-[24rem] flex-col gap-2 overflow-y-auto">
        {visible.map((row) => {
          const stop = row.stop;
          return (
            <li key={row.key} className="flex items-start gap-2">
              <span className="w-4 pt-2 text-xs text-[#4A5A52]">{row.position}</span>
              <div
                className="min-w-0 flex-1 rounded-xl border border-[#E2E9E5] px-3 py-2"
                draggable={canWrite && row.card?.status === 'SCHEDULED'}
                onDragStart={(event) => {
                  if (!row.card) {
                    return;
                  }
                  event.dataTransfer.setData('text/plain', row.card.id);
                  event.dataTransfer.effectAllowed = 'move';
                }}
              >
                <p className="truncate text-sm font-medium text-[#0E2218]">
                  {row.customer} · {row.address}
                </p>
                <p className="text-xs text-[#4A5A52]">
                  {row.qty} × {prettyUnit(row.unit)}
                  {row.product ? ` · ${row.product}` : ''}
                </p>
                {canWrite && stop && stop.status === 'OUT' ? (
                  <span className="mt-2 flex flex-wrap items-center gap-1">
                    <Button size="xs" variant="outline" onClick={() => onMark(stop.id, 'DELIVERED')}>
                      {t('admin.dispatch.delivered')}
                    </Button>
                    <input
                      className="h-6 w-24 rounded-md border border-[#E2E9E5] px-2 text-xs"
                      placeholder={t('admin.dispatch.reason')}
                      value={reasons[stop.id] ?? ''}
                      onChange={(event) => onReason(stop.id, event.target.value)}
                    />
                    <Button size="xs" variant="outline" onClick={() => onMark(stop.id, 'FAILED')}>
                      {t('admin.dispatch.failed')}
                    </Button>
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      {rows.length > 3 ? (
        <button type="button" className="text-start text-xs font-medium text-[#00803A]" onClick={onToggle}>
          + {t('admin.dispatch.more')}
        </button>
      ) : null}
      <div className="mt-auto flex items-center gap-2">
        <Button variant="outline" size="sm" className="rounded-lg border-[#E2E9E5] bg-white" disabled={!rider.route} onClick={onPrint}>
          <Printer aria-hidden="true" />
          {t('admin.dispatch.print')}
        </Button>
        {canWrite ? (
          <Button
            variant="outline"
            size="sm"
            className="rounded-lg border-[#B7E0C4] bg-white text-[#00803A] hover:bg-[#EAF5EE] hover:text-[#00803A]"
            disabled={busy}
            onClick={onSend}
          >
            <MessageCircle aria-hidden="true" />
            {t('admin.dispatch.whatsapp')}
          </Button>
        ) : null}
      </div>
    </section>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: 'green' | 'warm' }) {
  const shell = tone === 'warm' ? 'border-[#F3E6D0] bg-[#FFF8F1]' : 'border-[#E2E9E5] bg-white';
  const color = tone === 'green' ? 'text-[#00803A]' : tone === 'warm' ? 'text-[#C56A1A]' : 'text-[#0E2218]';
  return (
    <article className={`rounded-2xl border px-4 py-3 ${shell}`}>
      <p className="text-sm text-[#4A5A52]">{label}</p>
      <p className={`mt-1 text-3xl font-semibold tracking-tight ${color}`}>{value}</p>
    </article>
  );
}

function unassignedCards(board: Board): (Card & { zone: string })[] {
  return board.zones.flatMap((zone) => zone.unassigned.map((card) => ({ ...card, zone: zone.name })));
}

function riderColumns(board: Board): RiderCol[] {
  const zoneName = new Map(board.zones.map((zone) => [zone.id, zone.name]));
  const riders = new Map<string, RiderCol>();
  for (const zone of board.zones) {
    for (const rider of zone.riders) {
      const current = riders.get(rider.id) ?? {
        id: rider.id,
        name: rider.name,
        zone: zone.name,
        cards: [],
        route: board.routes.find((route) => route.riderName === rider.name) ?? null,
      };
      current.cards.push(...rider.deliveries);
      riders.set(rider.id, current);
    }
  }
  for (const rider of riders.values()) {
    const counts = new Map<string, number>();
    for (const card of rider.cards) {
      const name = zoneName.get(card.zoneId) ?? rider.zone;
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    const top = [...counts.entries()].sort((left, right) => right[1] - left[1])[0];
    if (top && top[1] > 0) {
      rider.zone = top[0];
    }
  }
  return [...riders.values()].sort((left, right) => right.cards.length - left.cards.length || left.name.localeCompare(right.name));
}

function shownStops(rider: RiderCol): Shown[] {
  const used = new Set<string>();
  if (!rider.route) {
    return rider.cards.map((card, index) => shownFromCard(card, index + 1));
  }
  const matched = rider.route.stops.map((stop) => {
    const card = rider.cards.find((item) => !used.has(item.id) && item.customer === stop.customer && item.address === stop.address && item.qty === stop.qty);
    if (card) {
      used.add(card.id);
    }
    return {
      key: stop.id,
      position: stop.position,
      customer: stop.customer,
      address: stop.address,
      qty: stop.qty,
      unit: stop.unit,
      product: card?.product ?? '',
      card: card ?? null,
      stop,
    };
  });
  const rest = rider.cards.filter((card) => !used.has(card.id)).map((card, index) => shownFromCard(card, rider.route ? rider.route.stops.length + index + 1 : index + 1));
  return [...matched, ...rest];
}

function shownFromCard(card: Card, position: number): Shown {
  return {
    key: card.id,
    position,
    customer: card.customer,
    address: card.address,
    qty: card.qty,
    unit: card.unit,
    product: card.product,
    card,
    stop: null,
  };
}

function qtyLine(rows: { qty: number; unit: string }[]): string {
  const totals = new Map<string, number>();
  for (const row of rows) {
    totals.set(row.unit, (totals.get(row.unit) ?? 0) + row.qty);
  }
  return [...totals.entries()]
    .sort((left, right) => unitRank(left[0]) - unitRank(right[0]))
    .map(([unit, qty]) => `${qty} × ${prettyUnit(unit)}`)
    .join(' · ');
}

function stopCount(board: Board): number {
  return board.zones.reduce((sum, zone) => sum + zone.unassigned.length + zone.riders.reduce((inner, rider) => inner + rider.deliveries.length, 0), 0);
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

function litersEach(unit: string): number | null {
  const compact = unit.replace(/\s/g, '').toLowerCase();
  if (compact === '1l') {
    return 1;
  }
  if (compact === '0.5l' || compact === '500ml') {
    return 0.5;
  }
  const match = /^(\d+(?:\.\d+)?)l$/.exec(compact);
  return match ? Number(match[1]) : null;
}

function stockLabel(value: unknown, locale: 'en' | 'ur'): string | null {
  if (typeof value !== 'object' || value === null || !('products' in value)) {
    return null;
  }
  const products = value.products;
  if (!Array.isArray(products)) {
    return null;
  }
  let liters = 0;
  let counted = false;
  for (const product of products) {
    if (typeof product !== 'object' || product === null) {
      continue;
    }
    const unit = 'unit' in product && typeof product.unit === 'string' ? product.unit : '';
    const onHand = 'onHand' in product && typeof product.onHand === 'number' ? product.onHand : null;
    const each = litersEach(unit);
    if (onHand === null || each === null) {
      continue;
    }
    liters += onHand * each;
    counted = true;
  }
  if (!counted) {
    return null;
  }
  const formatted = new Intl.NumberFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', { maximumFractionDigits: 1 }).format(Math.round(liters * 10) / 10);
  return `${formatted} L`;
}

function initials(name: string): string {
  const parts = name.split(/\s+/).filter((part) => part.length > 0);
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function longDate(iso: string, locale: 'en' | 'ur'): string {
  return new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00.000Z`));
}

function isBoard(value: unknown): value is Board {
  return typeof value === 'object' && value !== null && 'zones' in value && 'totals' in value && 'routes' in value;
}
