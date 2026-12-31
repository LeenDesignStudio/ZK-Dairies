'use client';

import type { MessageKey } from '@zk/i18n';
import { GripVertical, MessageCircle, Printer, Send, Wand2 } from 'lucide-react';
import { useEffect, useState, type DragEvent, type HTMLAttributes } from 'react';
import { DispatchTabs } from '@/components/dispatch-tabs';
import { Badge, Notice, Segmented, buttons, control } from '@/components/kit';
import { screenLead, screenTitle } from '@/components/screen';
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
  const [stock, setStock] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [date, setDate] = useState('');
  const [slot, setSlot] = useState<'MORNING' | 'EVENING'>('MORNING');
  const [reload, setReload] = useState(0);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  // Drop target under the pointer: a rider id, null for the unassigned list, undefined for none.
  const [over, setOver] = useState<string | null | undefined>(undefined);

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
      setStock(stockResponse.ok ? stockLiters(stockBody) : null);
    })();
  }, [call, canStock, date, locale, slot, reload]);

  async function run(path: '/dispatch/auto' | '/dispatch/routes', riderId?: string): Promise<void> {
    if (!board) {
      return;
    }
    setBusy(true);
    const response = await call(path, { method: 'POST', body: JSON.stringify({ date: board.date, slot: board.slot, ...(riderId ? { riderId } : {}) }) });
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
  const liters = new Intl.NumberFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', { maximumFractionDigits: 1 });
  const when = board ? longDate(board.date, locale) : '';
  const loose = board ? unassignedCards(board) : [];
  const riders = board ? riderColumns(board) : [];
  const loads = [...(board?.totals ?? [])].sort((left, right) => unitRank(left.unit) - unitRank(right.unit));
  const needed = loads.reduce((sum, row) => sum + row.qty * (litersEach(row.unit) ?? 0), 0);
  const short = stock !== null && stock < needed;
  const zones = groupByZone(loose);

  function dragProps(zone: string | null) {
    return {
      onDragOver: (event: DragEvent<HTMLElement>) => {
        event.preventDefault();
        if (over !== zone) {
          setOver(zone);
        }
      },
      onDragLeave: (event: DragEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOver((current) => (current === zone ? undefined : current));
        }
      },
      onDrop: (event: DragEvent<HTMLElement>) => {
        setOver(undefined);
        dropOn(event, zone);
      },
    };
  }

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className={screenTitle}>{t('admin.section.dispatch')}</h1>
          <p className={screenLead}>{when ? `${when} · ${t('admin.dispatch.locked')}` : t('admin.dispatch.locked')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            aria-label={t('admin.dispatch.date')}
            className={control.replace('w-full', 'w-40')}
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
          <div className="w-52">
            <Segmented
              value={slot}
              onChange={setSlot}
              options={[
                { value: 'MORNING', label: t('admin.deliveries.morning') },
                { value: 'EVENING', label: t('admin.deliveries.evening') },
              ]}
            />
          </div>
          {canWrite ? (
            <>
              <button type="button" className={buttons.secondary} disabled={busy || !board} onClick={() => void run('/dispatch/auto')}>
                <Wand2 aria-hidden="true" className="size-4" />
                {t('admin.dispatch.auto')}
              </button>
              <button type="button" className={buttons.primary} disabled={busy || !board} onClick={() => void run('/dispatch/routes')}>
                <Send aria-hidden="true" className="size-4" />
                {t('admin.dispatch.sendAll')}
              </button>
            </>
          ) : null}
        </div>
      </div>
      <DispatchTabs active="/dispatch" />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(10rem,1fr))]">
        <Metric label={t('admin.nav.deliveries')} value={count.format(board ? stopCount(board) : 0)} />
        {loads.map((row) => (
          <Metric key={row.productId} label={`${prettyUnit(row.unit)} ${t('admin.dispatch.toLoad')}`} value={count.format(row.qty)} />
        ))}
        {stock !== null ? (
          <Metric
            label={t('admin.dispatch.stock')}
            value={`${liters.format(stock)} L`}
            tone={short ? 'warm' : 'green'}
            detail={short ? t('admin.dispatch.short') : undefined}
          />
        ) : null}
        <Metric label={t('admin.dispatch.unassigned')} value={count.format(loose.length)} tone={loose.length > 0 ? 'warm' : undefined} />
      </div>
      {board && board.zones.length === 0 ? <p className="text-sm text-[#4A5A52]">{t('admin.dispatch.empty')}</p> : null}
      <div className="grid items-start gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <section
          aria-label={t('admin.dispatch.unassigned')}
          className={`flex min-w-0 flex-col rounded-2xl border bg-white lg:sticky lg:top-23 lg:max-h-[calc(100vh-6.75rem)] ${over === null ? 'border-[#00803A] ring-2 ring-[#D3ECDC]' : 'border-[#E2E9E5]'}`}
          {...dragProps(null)}
        >
          <header className="border-b border-[#E2E9E5] px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#0E2218]">{t('admin.dispatch.unassigned')}</h2>
              <Badge tone={loose.length > 0 ? 'warning' : 'neutral'}>{count.format(loose.length)}</Badge>
            </div>
            {canWrite ? <p className="mt-0.5 text-xs text-[#4A5A52]">{t('admin.dispatch.drag')}</p> : null}
          </header>
          <div className="flex min-h-24 flex-col gap-4 overflow-y-auto p-3">
            {zones.map(([zone, cards]) => (
              <div key={zone} className="flex flex-col gap-1.5">
                <p className="px-1 text-[11px] font-semibold tracking-wide text-[#4A5A52] uppercase">
                  {zone} · {count.format(cards.length)}
                </p>
                {cards.map((card) => {
                  const movable = canWrite && card.status === 'SCHEDULED';
                  return (
                    <article
                      key={card.id}
                      aria-label={card.customer}
                      draggable={movable}
                      onDragStart={(event) => {
                        event.dataTransfer.setData('text/plain', card.id);
                        event.dataTransfer.effectAllowed = 'move';
                      }}
                      className={`group flex items-center gap-2 rounded-xl border border-[#E2E9E5] bg-white px-2.5 py-2 transition-colors ${movable ? 'cursor-grab hover:border-[#B7E0C4] hover:bg-[#F6FBF8] active:cursor-grabbing' : ''}`}
                    >
                      {movable ? <GripVertical aria-hidden="true" className="size-4 shrink-0 text-[#B4C0B9] group-hover:text-[#4A5A52]" /> : null}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-[#0E2218]">{card.customer}</span>
                        <span className="block truncate text-xs text-[#4A5A52]">{card.address || card.product}</span>
                      </span>
                      <QtyPill qty={card.qty} unit={card.unit} />
                    </article>
                  );
                })}
              </div>
            ))}
            {loose.length === 0 && board ? <p className="px-1 py-6 text-center text-xs text-[#4A5A52]">—</p> : null}
          </div>
        </section>
        <div className="grid items-start gap-4 [grid-template-columns:repeat(auto-fill,minmax(16rem,1fr))]">
          {riders.map((rider) => (
            <RiderColumn
              key={rider.id}
              rider={rider}
              canWrite={canWrite}
              busy={busy}
              highlight={over === rider.id}
              expanded={open[rider.id] ?? false}
              t={t}
              count={count}
              onToggle={() => setOpen((current) => ({ ...current, [rider.id]: !current[rider.id] }))}
              drag={dragProps(rider.id)}
              onPrint={() => {
                if (rider.route) {
                  void openPdf(rider.route.id);
                }
              }}
              onSend={() => void run('/dispatch/routes', rider.id)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function RiderColumn({
  rider,
  canWrite,
  busy,
  highlight,
  expanded,
  t,
  count,
  onToggle,
  drag,
  onPrint,
  onSend,
}: {
  rider: RiderCol;
  canWrite: boolean;
  busy: boolean;
  highlight: boolean;
  expanded: boolean;
  t: (key: MessageKey) => string;
  count: Intl.NumberFormat;
  onToggle: () => void;
  drag: Pick<HTMLAttributes<HTMLElement>, 'onDragOver' | 'onDragLeave' | 'onDrop'>;
  onPrint: () => void;
  onSend: () => void;
}) {
  const rows = shownStops(rider);
  // Assigned stops not yet sent to the rider; the WhatsApp button sends them.
  const waiting = rows.some((row) => row.card?.status === 'SCHEDULED');
  const sent = Boolean(rider.route) && !waiting;
  const visible = expanded ? rows : rows.slice(0, 4);
  const parts = qtyLine(rows);
  return (
    <section
      aria-label={rider.name}
      className={`flex min-w-0 flex-col rounded-2xl border bg-white transition-shadow ${highlight ? 'border-[#00803A] ring-2 ring-[#D3ECDC]' : 'border-[#E2E9E5]'}`}
      {...drag}
    >
      <header className="flex items-center gap-3 border-b border-[#E2E9E5] px-4 py-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#00803A] text-xs font-semibold text-white">{initials(rider.name)}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-[#0E2218]">{rider.name}</span>
          <span className="block truncate text-xs text-[#4A5A52]">
            {rider.zone} · {count.format(rows.length)} {t(rows.length === 1 ? 'admin.dispatch.stop' : 'admin.dispatch.stops')}
          </span>
        </span>
        <Badge tone={sent ? 'success' : 'neutral'}>{sent ? t('admin.dispatch.sent') : t('admin.dispatch.draft')}</Badge>
      </header>
      <div className="flex flex-1 flex-col gap-2 p-3">
        {rows.length === 0 ? (
          <div className={`flex min-h-28 flex-1 items-center justify-center rounded-xl border-2 border-dashed px-3 text-center text-xs ${highlight ? 'border-[#00803A] bg-[#F6FBF8] text-[#00803A]' : 'border-[#E2E9E5] text-[#94A39B]'}`}>
            {canWrite ? t('admin.dispatch.dropHere') : t('admin.dispatch.empty')}
          </div>
        ) : (
          <>
            {parts ? <p className="px-1 text-xs font-medium text-[#4A5A52]">{parts}</p> : null}
            <ol className="flex max-h-[26rem] flex-col gap-1.5 overflow-y-auto">
              {visible.map((row) => {
                const movable = canWrite && row.card?.status === 'SCHEDULED';
                const done = row.stop && row.stop.status !== 'OUT' ? row.stop.status : null;
                return (
                  <li
                    key={row.key}
                    className={`flex items-center gap-2.5 rounded-xl bg-[#F6F8F7] px-2.5 py-2 ${movable ? 'cursor-grab active:cursor-grabbing' : ''}`}
                    draggable={movable}
                    onDragStart={(event) => {
                      if (!row.card) {
                        return;
                      }
                      event.dataTransfer.setData('text/plain', row.card.id);
                      event.dataTransfer.effectAllowed = 'move';
                    }}
                  >
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold text-[#0E2218] tabular-nums">{row.position}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-[#0E2218]">{row.customer}</span>
                      <span className="block truncate text-xs text-[#4A5A52]">{row.address}</span>
                    </span>
                    {done ? (
                      <Badge tone={done === 'DELIVERED' ? 'success' : 'danger'}>{t(done === 'DELIVERED' ? 'admin.dispatch.delivered' : 'admin.dispatch.failed')}</Badge>
                    ) : (
                      <QtyPill qty={row.qty} unit={row.unit} />
                    )}
                  </li>
                );
              })}
            </ol>
            {rows.length > 4 ? (
              <button type="button" className={`${buttons.link} self-start px-1 text-xs`} onClick={onToggle}>
                {expanded ? '−' : `+ ${count.format(rows.length - 4)}`} {t('admin.dispatch.more')}
              </button>
            ) : null}
          </>
        )}
      </div>
      <footer className="flex items-center gap-2 border-t border-[#E2E9E5] px-3 py-2.5">
        <button type="button" className={`${buttons.secondary} h-8 flex-1 px-3 text-xs`} disabled={!rider.route} onClick={onPrint}>
          <Printer aria-hidden="true" className="size-3.5" />
          {t('admin.dispatch.print')}
        </button>
        {canWrite ? (
          <button type="button" className={`${buttons.soft} h-8 flex-1 px-3 text-xs`} disabled={busy || !waiting} onClick={onSend}>
            <MessageCircle aria-hidden="true" className="size-3.5" />
            {t('admin.dispatch.whatsapp')}
          </button>
        ) : null}
      </footer>
    </section>
  );
}

function QtyPill({ qty, unit }: { qty: number; unit: string }) {
  return <span className="shrink-0 rounded-md bg-[#EAF5EE] px-1.5 py-0.5 text-xs font-semibold text-[#0A4026] tabular-nums">{`${qty} × ${prettyUnit(unit)}`}</span>;
}

function Metric({ label, value, tone, detail }: { label: string; value: string; tone?: 'green' | 'warm'; detail?: string }) {
  const shell = tone === 'warm' ? 'border-[#F3E6D0] bg-[#FFF8F1]' : 'border-[#E2E9E5] bg-white';
  const color = tone === 'green' ? 'text-[#00803A]' : tone === 'warm' ? 'text-[#C56A1A]' : 'text-[#0E2218]';
  return (
    <article className={`rounded-2xl border px-4 py-3 ${shell}`}>
      <p className="text-sm text-[#4A5A52]">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tracking-tight tabular-nums ${color}`}>{value}</p>
      {detail ? <p className="mt-0.5 text-xs text-[#C56A1A]">{detail}</p> : null}
    </article>
  );
}

function groupByZone(cards: (Card & { zone: string })[]): [string, (Card & { zone: string })[]][] {
  const groups = new Map<string, (Card & { zone: string })[]>();
  for (const card of cards) {
    groups.set(card.zone, [...(groups.get(card.zone) ?? []), card]);
  }
  return [...groups.entries()];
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

function stockLiters(value: unknown): number | null {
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
  return counted ? Math.round(liters * 10) / 10 : null;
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
