import type { OutboxItem } from './queue';

export type Stop = {
  id: string;
  index: number;
  customerId: string;
  name: string;
  address: string;
  instructions: string;
  product: string;
  unit: string;
  qty: number;
  status: string;
  reason: string | null;
  doneAt: string | null;
  lat: string;
  lng: string;
  extras: { name: string; unit: string; qty: number }[];
  wallet: number | null;
  cashDue: number;
};

export type LoadLine = { productId: string; name: string; unit: string; qty: number; taken: number };

export type Route = { id: string; slot: string; zones: string[]; loaded: boolean; load: LoadLine[]; km: number | null; stops: Stop[] };

export type Home = {
  name: string;
  phone: string;
  zones: string[];
  shiftOpen: boolean;
  startedAt: string | null;
  minutes: number;
  total: number;
  delivered: number;
  failed: number;
  failReason: string | null;
  missed: number;
  skipped: number;
  returned: number;
  onTimeRate: number | null;
  rating: number | null;
  collected: number;
  invoiceCash: number;
  walletCash: number;
  handed: number;
  closed: boolean;
  cashExpected: number;
  receivers: { id: string; name: string; role: string }[];
};

export type CashLine = { id: string; name: string; amount: number; kind: 'INVOICE' | 'WALLET'; at: string; stop: number | null; receipt: string };

export type Day = { home: Home; routes: Route[]; cash: CashLine[] };

export function isDone(stop: Stop): boolean {
  return stop.status !== 'OUT' && stop.status !== 'SCHEDULED';
}

export function nextStop(route: Route): Stop | null {
  return route.stops.find((stop) => !isDone(stop)) ?? null;
}

/** The run the rider is on: the first with a stop still open, otherwise the last one. */
export function currentRoute(routes: readonly Route[]): Route | null {
  return routes.find((route) => nextStop(route) !== null) ?? routes[routes.length - 1] ?? null;
}

export function findStop(routes: readonly Route[], id: string): { route: Route; stop: Stop } | null {
  for (const route of routes) {
    const stop = route.stops.find((item) => item.id === id);
    if (stop) {
      return { route, stop };
    }
  }
  return null;
}

/** Show actions that are still on the phone as if they had been sent. */
export function withWaiting(day: Day, items: readonly OutboxItem[]): Day {
  return items.filter((item) => item.state === 'WAITING').reduce(applyItem, day);
}

function applyItem(day: Day, item: OutboxItem): Day {
  const stopId = item.meta.stopId ?? '';
  const body = bodyOf(item);
  switch (item.meta.action) {
    case 'SHIFT_START':
      return { ...day, home: { ...day.home, shiftOpen: true, startedAt: item.at } };
    case 'SHIFT_END':
      return { ...day, home: { ...day.home, shiftOpen: false, startedAt: null } };
    case 'LOAD':
      return { ...day, routes: day.routes.map((route) => (route.id === body.routeId ? { ...route, loaded: true, load: takenLoad(route.load, body.lines) } : route)) };
    case 'DELIVER':
      return count(changeStop(day, stopId, { status: 'DELIVERED', doneAt: item.at, reason: null }), 'delivered');
    case 'FAIL':
      return count(changeStop(day, stopId, { status: 'FAILED', doneAt: item.at, reason: item.meta.extra ?? null }), 'failed');
    case 'RETRY':
      return changeStop(day, stopId, { status: 'OUT', doneAt: null, reason: null });
    case 'LATER':
      return { ...day, routes: day.routes.map((route) => moveLast(route, stopId)) };
    case 'CASH':
    case 'WALLET':
      return addCash(day, item, typeof body.amount === 'number' ? body.amount : 0);
    case 'HANDOVER':
      return { ...day, home: { ...day.home, handed: typeof body.amount === 'number' ? body.amount : day.home.handed } };
    case 'REPORT':
    case 'LOCATION':
      return day;
  }
}

function bodyOf(item: OutboxItem): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(item.body);
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function changeStop(day: Day, id: string, change: Partial<Stop>): Day {
  return {
    ...day,
    routes: day.routes.map((route) => ({ ...route, stops: route.stops.map((stop) => (stop.id === id ? { ...stop, ...change } : stop)) })),
  };
}

function count(day: Day, key: 'delivered' | 'failed'): Day {
  return { ...day, home: { ...day.home, [key]: day.home[key] + 1, ...(key === 'failed' ? { missed: day.home.missed + 1 } : {}) } };
}

function moveLast(route: Route, id: string): Route {
  const stop = route.stops.find((item) => item.id === id);
  if (!stop) {
    return route;
  }
  const stops = [...route.stops.filter((item) => item.id !== id), stop];
  return { ...route, stops: stops.map((item, index) => ({ ...item, index: index + 1 })) };
}

function takenLoad(load: readonly LoadLine[], lines: unknown): LoadLine[] {
  const taken = new Map<unknown, unknown>(
    (Array.isArray(lines) ? (lines as unknown[]) : []).flatMap((line) =>
      typeof line === 'object' && line !== null && 'productId' in line && 'qty' in line ? [[line.productId, line.qty] as const] : [],
    ),
  );
  return load.map((line) => {
    const qty = taken.get(line.productId);
    return typeof qty === 'number' ? { ...line, taken: qty } : line;
  });
}

function addCash(day: Day, item: OutboxItem, amount: number): Day {
  const kind = item.meta.action === 'WALLET' ? 'WALLET' : 'INVOICE';
  const line: CashLine = { id: item.id, name: item.meta.name ?? '', amount, kind, at: item.at, stop: null, receipt: '' };
  const home = day.home;
  return {
    ...day,
    cash: [line, ...day.cash],
    home: {
      ...home,
      collected: home.collected + amount,
      invoiceCash: home.invoiceCash + (kind === 'INVOICE' ? amount : 0),
      walletCash: home.walletCash + (kind === 'WALLET' ? amount : 0),
    },
  };
}
