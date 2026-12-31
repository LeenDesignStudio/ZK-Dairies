import { BadRequestException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { t } from '@zk/i18n';
import { PrismaClient } from '@zk/db';
import { businessDateIso, formatRupees } from '@zk/shared';
import type { MapsProvider, StorageProvider, WhatsAppProvider } from '../providers/types.js';
import { MAPS, STORAGE, WHATSAPP } from '../providers/tokens.js';
import { loadOutByProduct } from '../inventory/balance.js';
import { NotifyService } from '../notify/notify.service.js';
import { WhatsAppUpdates } from '../whatsapp/updates.service.js';
import { SignupReferralService } from '../referrals/signup-referral.service.js';
import { RewardsService } from '../rewards/rewards.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { paysCash } from '../reconciliation/reconcile.js';
import { addonLines } from '../run/addons.js';
import { manifestSheetPdf, type ManifestSheet } from './manifest-sheet.js';
import { readSlots, SLOT_SETTING } from '../schedule/slots.js';
import { autoAssign, orderStops, pouchTotals, type StopPoint } from './route-order.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function asDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function iso(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function numberOf(value: { toString(): string }): number {
  return Number(value.toString());
}

function pointOf(value: unknown): { lat: number; lng: number } | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const lat = Number(record.lat);
  const lng = Number(record.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }
  return { lat, lng };
}

type SlotName = 'MORNING' | 'EVENING';

type BoardCard = {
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
  slot: SlotName;
  totals: { productId: string; name: string; unit: string; qty: number }[];
  zones: {
    id: string;
    name: string;
    unassigned: BoardCard[];
    riders: { id: string; name: string; phone: string; pouches: number; deliveries: BoardCard[] }[];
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

export type ManifestStop = {
  id: string;
  position: number;
  customer: string;
  address: string;
  instructions: string;
  qty: number;
  unit: string;
  product: string;
  extras: { name: string; unit: string; qty: number }[];
  cash: number;
  status: string;
  reason: string | null;
};

export type Manifest = {
  id: string;
  rider: string;
  zones: string[];
  sent: boolean;
  load: { name: string; unit: string; qty: number }[];
  cash: number;
  cashCustomers: number;
  stops: ManifestStop[];
};

@Injectable()
export class DispatchService {
  constructor(
    @Inject(PrismaClient) private readonly prisma: PrismaClient,
    @Inject(MAPS) private readonly maps: MapsProvider,
    @Inject(STORAGE) private readonly storage: StorageProvider,
    @Inject(WHATSAPP) private readonly whatsapp: WhatsAppProvider,
    @Inject(WalletService) private readonly wallet: WalletService,
    @Inject(RewardsService) private readonly rewards: RewardsService,
    @Optional() @Inject(NotifyService) private readonly notify?: NotifyService,
    @Optional() @Inject(WhatsAppUpdates) private readonly updates?: WhatsAppUpdates,
    @Optional() @Inject(SignupReferralService) private readonly referrals?: SignupReferralService,
  ) {}

  async board(date: string, slot: SlotName): Promise<Board> {
    const [deliveries, riders, routes] = await Promise.all([
      this.prisma.delivery.findMany({
        where: { date: asDate(date), slot, status: { not: 'SKIPPED' } },
        include: {
          zone: true,
          rider: true,
          subscription: { include: { customer: true, address: true, product: true } },
        },
        orderBy: { zoneId: 'asc' },
      }),
      this.prisma.rider.findMany({ where: { active: true }, include: { zones: true }, orderBy: { name: 'asc' } }),
      this.prisma.route.findMany({
        where: { date: asDate(date), slot },
        include: {
          rider: true,
          manifest: true,
          stops: { orderBy: { position: 'asc' }, include: { delivery: { include: { subscription: { include: { customer: true, address: true, product: true } } } } } },
        },
      }),
    ]);
    const zones = new Map<string, { id: string; name: string }>();
    for (const delivery of deliveries) {
      zones.set(delivery.zoneId, { id: delivery.zone.id, name: delivery.zone.name });
    }
    const cards = deliveries.map((delivery) => ({
      id: delivery.id,
      zoneId: delivery.zoneId,
      customer: delivery.subscription.customer.name,
      address: delivery.subscription.address.text,
      qty: delivery.qty,
      unit: delivery.subscription.product.unit,
      product: delivery.subscription.product.name,
      status: String(delivery.status),
      riderId: delivery.riderId,
    }));
    return {
      date,
      slot,
      totals: pouchTotals(
        deliveries.map((delivery) => ({
          productId: delivery.subscription.productId,
          name: delivery.subscription.product.name,
          unit: delivery.subscription.product.unit,
          qty: delivery.qty,
          status: delivery.status,
        })),
      ),
      zones: [...zones.values()]
        .sort((left, right) => left.name.localeCompare(right.name))
        .map((zone) => ({
          ...zone,
          unassigned: cards.filter((card) => card.zoneId === zone.id && !card.riderId),
          riders: riders
            .filter((rider) => rider.zones.some((item) => item.id === zone.id))
            .map((rider) => {
              const assigned = cards.filter((card) => card.zoneId === zone.id && card.riderId === rider.id);
              return {
                id: rider.id,
                name: rider.name,
                phone: rider.phone,
                pouches: assigned.reduce((sum, card) => sum + card.qty, 0),
                deliveries: assigned,
              };
            }),
        })),
      routes: routes.map((route) => ({
        id: route.id,
        riderName: route.rider.name,
        totalQty: route.stops.reduce((sum, stop) => sum + stop.delivery.qty, 0),
        stops: route.stops.map((stop) => ({
          id: stop.id,
          position: stop.position,
          customer: stop.delivery.subscription.customer.name,
          address: stop.delivery.subscription.address.text,
          qty: stop.delivery.qty,
          unit: stop.delivery.subscription.product.unit,
          status: String(stop.delivery.status),
          reason: stop.delivery.failureReason,
        })),
      })),
    };
  }

  async auto(date: string, slot: SlotName): Promise<{ assigned: number }> {
    const [deliveries, riders] = await Promise.all([
      this.prisma.delivery.findMany({ where: { date: asDate(date), slot }, select: { id: true, zoneId: true, qty: true, riderId: true, status: true } }),
      this.prisma.rider.findMany({ where: { active: true }, include: { zones: { select: { id: true } } } }),
    ]);
    const updates = autoAssign(
      deliveries,
      riders.map((rider) => ({ id: rider.id, zoneIds: rider.zones.map((zone) => zone.id) })),
    );
    await this.prisma.$transaction(
      updates.map((update) => this.prisma.delivery.update({ where: { id: update.id }, data: { riderId: update.riderId } })),
    );
    return { assigned: updates.length };
  }

  /** Orders each rider's stops and sends the manifest. With `riderId`, only that rider's. */
  async build(date: string, slot: SlotName, riderId?: string): Promise<{ routes: number; stops: number }> {
    const depot = await this.depot();
    const deliveries = await this.prisma.delivery.findMany({
      where: { date: asDate(date), slot, status: 'SCHEDULED', riderId: riderId ?? { not: null } },
      include: { rider: true, subscription: { include: { customer: true, address: true, product: true } } },
    });
    const byRider = new Map<string, typeof deliveries>();
    for (const delivery of deliveries) {
      if (!delivery.riderId) {
        continue;
      }
      const group = byRider.get(delivery.riderId) ?? [];
      group.push(delivery);
      byRider.set(delivery.riderId, group);
    }
    let routes = 0;
    let stops = 0;
    for (const [riderId, group] of byRider) {
      const added = await this.buildRider(date, slot, riderId, group, depot);
      if (added > 0) {
        routes += 1;
        stops += added;
      }
    }
    return { routes, stops };
  }

  async markStop(
    stopId: string,
    status: 'DELIVERED' | 'FAILED',
    reason: string | null,
    deliveredQty: number | null,
    /** The rider app tells the customer itself, once the proof is saved. */
    tell = true,
  ): Promise<{ id: string; status: string }> {
    if (status === 'FAILED' && (!reason || reason.trim().length === 0)) {
      throw new BadRequestException('A failed stop needs a reason');
    }
    const stop = await this.prisma.routeStop.findUnique({
      where: { id: stopId },
      include: { delivery: { include: { subscription: { include: { product: true } } } } },
    });
    if (!stop) {
      throw new NotFoundException('Stop not found');
    }
    if (stop.delivery.status !== 'OUT') {
      throw new BadRequestException('That stop is not out for delivery');
    }
    const planned = stop.delivery.qty;
    if (status === 'DELIVERED' && deliveredQty !== null && deliveredQty > planned) {
      throw new BadRequestException('Delivered quantity is too high');
    }
    const delivered = status === 'DELIVERED' ? (deliveredQty ?? planned) : 0;
    await this.wallet.applyDelivery({
      deliveryId: stop.deliveryId,
      customerId: stop.delivery.subscription.customerId,
      zoneId: stop.delivery.zoneId,
      status,
      reason: status === 'FAILED' ? (reason?.trim() ?? null) : null,
      plannedQty: planned,
      deliveredQty: delivered,
      unitPrice: stop.delivery.subscription.product.price,
    });
    if (delivered > 0) {
      await this.noteReward(stop.deliveryId, stop.delivery.subscription.customerId);
    }
    if (tell) {
      await this.tell(stop.delivery.subscription.customerId, stop.deliveryId, status);
    }
    return { id: stop.id, status };
  }

  async tell(customerId: string, deliveryId: string, status: 'DELIVERED' | 'FAILED'): Promise<void> {
    if (!this.notify) {
      return;
    }
    const updates = this.updates;
    const chat = updates ? () => (status === 'DELIVERED' ? updates.delivered(deliveryId) : updates.failed(deliveryId)) : undefined;
    try {
      await this.notify.sendEvent({ customerId, event: 'DELIVERY', detail: status, chat });
    } catch (error) {
      console.error(`Notify: ${error instanceof Error ? error.message : 'failed'}`);
    }
  }

  private async noteReward(deliveryId: string, customerId: string): Promise<void> {
    try {
      await this.rewards.onDelivery(deliveryId, customerId);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'failed';
      console.error(`Delivery reward: ${message}`);
    }
    try {
      await this.referrals?.onDelivery(deliveryId);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'failed';
      console.error(`Referral discount: ${message}`);
    }
  }

  /** Every rider's printed sheet for one run: load-out, cash to collect, and the stops in route order. */
  async manifests(date: string, slot: SlotName): Promise<{ date: string; slot: SlotName; routes: Manifest[] }> {
    const routes = await this.prisma.route.findMany({
      where: { date: asDate(date), slot },
      include: {
        rider: true,
        manifest: { select: { id: true } },
        stops: {
          orderBy: { position: 'asc' },
          include: {
            delivery: {
              include: {
                zone: { select: { name: true } },
                subscription: {
                  include: {
                    address: true,
                    product: true,
                    customer: { select: { name: true, billingMode: true, payments: { where: { status: 'CONFIRMED' }, select: { method: true } } } },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { rider: { name: 'asc' } },
    });
    const addons = await addonLines(this.prisma, routes.map((route) => route.id));
    return {
      date,
      slot,
      routes: routes.map((route) => {
        const stops: ManifestStop[] = route.stops.map((stop) => {
          const { delivery } = stop;
          const { customer, address, product } = delivery.subscription;
          const cashCustomer = customer.billingMode === 'INVOICE' && paysCash(customer.payments.map((payment) => payment.method));
          return {
            id: stop.id,
            position: stop.position,
            customer: customer.name,
            address: address.text,
            instructions: address.instructions ?? '',
            qty: delivery.qty,
            unit: product.unit,
            product: product.name,
            extras: addons.filter((line) => line.deliveryId === delivery.id).map((line) => ({ name: line.name, unit: line.unit, qty: line.qty })),
            cash: cashCustomer ? delivery.qty * (delivery.unitPrice ?? product.price) : 0,
            status: String(delivery.status),
            reason: delivery.failureReason,
          };
        });
        const load = new Map<string, { name: string; unit: string; qty: number }>();
        const add = (name: string, unit: string, qty: number) => {
          const line = load.get(`${name}|${unit}`) ?? { name, unit, qty: 0 };
          line.qty += qty;
          load.set(`${name}|${unit}`, line);
        };
        for (const stop of stops) {
          add(stop.product, stop.unit, stop.qty);
          for (const extra of stop.extras) {
            add(extra.name, extra.unit, extra.qty);
          }
        }
        const owing = stops.filter((stop) => stop.cash > 0);
        return {
          id: route.id,
          rider: route.rider.name,
          zones: [...new Set(route.stops.map((stop) => stop.delivery.zone.name))],
          sent: route.manifest !== null,
          load: [...load.values()],
          cash: owing.reduce((sum, stop) => sum + stop.cash, 0),
          cashCustomers: owing.length,
          stops,
        };
      }),
    };
  }

  async pdf(routeId: string): Promise<Uint8Array> {
    const route = await this.prisma.route.findUnique({ where: { id: routeId }, select: { date: true, slot: true } });
    if (!route) {
      throw new NotFoundException('Manifest not found');
    }
    const date = iso(route.date);
    const run = await this.manifests(date, route.slot);
    const manifest = run.routes.find((row) => row.id === routeId);
    if (!manifest) {
      throw new NotFoundException('Manifest not found');
    }
    const row = await this.prisma.setting.findUnique({ where: { key: SLOT_SETTING } });
    const span = readSlots(row?.value)[route.slot === 'MORNING' ? 'morning' : 'evening'];
    return manifestSheetPdf(sheetOf(manifest, date, route.slot, `${span.from}–${span.to}`));
  }

  private async depot(): Promise<{ lat: number; lng: number }> {
    const row = await this.prisma.setting.findUnique({ where: { key: 'depot' } });
    const point = pointOf(row?.value);
    if (!point) {
      throw new BadRequestException('depot is not a point');
    }
    return point;
  }

  private async buildRider(
    date: string,
    slot: SlotName,
    riderId: string,
    group: {
      id: string;
      qty: number;
      rider: { name: string; phone: string } | null;
      subscription: {
        product: { id: string; name: string; unit: string };
        customer: { name: string };
        address: { text: string; instructions: string | null; lat: { toString(): string }; lng: { toString(): string } };
      };
    }[],
    depot: { lat: number; lng: number },
  ): Promise<number> {
    const rider = group[0]?.rider;
    if (!rider) {
      return 0;
    }
    const points: StopPoint[] = group.map((delivery) => ({
      id: delivery.id,
      lat: numberOf(delivery.subscription.address.lat),
      lng: numberOf(delivery.subscription.address.lng),
    }));
    let optimised: string[] | null = null;
    try {
      optimised = await this.maps.optimiseRoute({
        origin: { lat: String(depot.lat), lng: String(depot.lng) },
        stops: points.map((point) => ({ id: point.id, lat: String(point.lat), lng: String(point.lng) })),
      });
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'not configured') {
        throw error;
      }
      optimised = null;
    }
    const order = orderStops(depot, points, optimised);
    const existing = await this.prisma.route.findFirst({
      where: { riderId, date: asDate(date), slot },
      include: { stops: { orderBy: { position: 'desc' }, take: 1 } },
    });
    const start = existing?.stops[0]?.position ?? 0;
    const route =
      existing ??
      (await this.prisma.route.create({
        data: { date: asDate(date), slot, riderId },
      }));
    await this.prisma.routeStop.createMany({
      data: order.map((deliveryId, index) => ({ routeId: route.id, position: start + index + 1, deliveryId })),
    });
    await this.prisma.delivery.updateMany({ where: { id: { in: order } }, data: { routeId: route.id, status: 'OUT' } });
    const loadOut = loadOutByProduct(group.map((delivery) => ({ productId: delivery.subscription.product.id, qty: delivery.qty })));
    if (loadOut.length > 0) {
      await this.prisma.stockMovement.createMany({
        data: loadOut.map((row) => ({ type: 'OUT_TO_ROUTE' as const, productId: row.productId, qty: row.qty, date: asDate(date), note: rider.name })),
      });
    }
    const full = await this.prisma.routeStop.findMany({
      where: { routeId: route.id },
      orderBy: { position: 'asc' },
      include: { delivery: { include: { subscription: { include: { customer: true, address: true, product: true } } } } },
    });
    const slotLabel = t('en', slot === 'MORNING' ? 'admin.deliveries.morning' : 'admin.deliveries.evening');
    const fullLines = [
      t('en', 'dispatch.manifest.brand'),
      t('en', 'dispatch.manifest.heading').replaceAll('{name}', rider.name).replaceAll('{date}', date).replaceAll('{slot}', slotLabel),
      t('en', 'dispatch.manifest.load').replaceAll('{qty}', String(full.reduce((sum, stop) => sum + stop.delivery.qty, 0))),
      '',
    ];
    for (const stop of full) {
      const address = stop.delivery.subscription.address;
      const map = `https://maps.google.com/maps?q=${numberOf(address.lat)},${numberOf(address.lng)}`;
      const note = address.instructions ? ` (${address.instructions})` : '';
      fullLines.push(
        t('en', 'dispatch.manifest.stop')
          .replaceAll('{position}', String(stop.position))
          .replaceAll('{name}', stop.delivery.subscription.customer.name)
          .replaceAll('{address}', address.text)
          .replaceAll('{note}', note),
      );
      fullLines.push(
        t('en', 'dispatch.manifest.qty')
          .replaceAll('{qty}', String(stop.delivery.qty))
          .replaceAll('{unit}', stop.delivery.subscription.product.unit)
          .replaceAll('{map}', map),
      );
    }
    await this.prisma.manifest.upsert({
      where: { routeId: route.id },
      create: { routeId: route.id, snapshot: fullLines },
      update: { snapshot: fullLines },
    });
    await this.storage.put({ key: `manifests/${route.id}.pdf`, body: await this.pdf(route.id), contentType: 'application/pdf' });
    await this.whatsapp.sendText({ to: rider.phone, body: fullLines.join('\n') });
    return order.length;
  }
}

/** The manifest's words and numbers, laid out for the PDF sheet (English: the PDF fonts are Latin only). */
export function sheetOf(manifest: Manifest, date: string, slot: SlotName, hours: string): ManifestSheet {
  const fill = (key: Parameters<typeof t>[1], values: Record<string, string | number>) =>
    Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), t('en', key));
  const longDate = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
  const sameUnit = (unit: string) => manifest.load.filter((line) => line.unit === unit).length > 1;
  return {
    brand: t('en', 'dispatch.manifest.brand'),
    title: t('en', 'desk.man.sheetTitle'),
    when: fill('desk.man.when', { date: longDate, slot: fill(slot === 'MORNING' ? 'desk.man.slot.MORNING' : 'desk.man.slot.EVENING', { hours }) }),
    rider: manifest.rider,
    riderLine: fill('desk.man.riderLine', { zones: manifest.zones.join(', ') || '—', count: manifest.stops.length }).replace(/ 1 stops$/, ' 1 stop'),
    notSent: manifest.sent ? null : t('en', 'desk.man.notSent'),
    load: {
      label: t('en', 'desk.man.load'),
      lines: manifest.load.map((line) => `${line.qty} × ${line.unit}${sameUnit(line.unit) ? ` ${line.name}` : ''}`),
    },
    cash: {
      label: t('en', 'desk.man.cash'),
      amount: manifest.cash > 0 ? formatRupees(manifest.cash) : null,
      detail: manifest.cash > 0 ? fill('desk.man.cashFrom', { count: manifest.cashCustomers }).replace(/ 1 customers$/, ' 1 customer') : t('en', 'desk.man.noCash'),
    },
    signatures: { label: t('en', 'desk.man.signatures'), dispatcher: t('en', 'desk.man.dispatcher'), rider: t('en', 'desk.man.rider') },
    columns: {
      no: t('en', 'desk.man.col.no'),
      customer: t('en', 'desk.man.col.customer'),
      address: t('en', 'desk.man.col.address'),
      qty: t('en', 'desk.man.col.qty'),
      instructions: t('en', 'desk.man.col.instructions'),
      cash: t('en', 'desk.man.col.cash'),
      done: t('en', 'desk.man.col.done'),
    },
    failed: t('en', 'desk.man.failed'),
    stops: manifest.stops.map((stop) => ({
      position: stop.position,
      customer: stop.customer,
      address: stop.address,
      instructions: stop.instructions,
      qty: [`${stop.qty} × ${stop.unit}`, ...stop.extras.map((extra) => (extra.qty > 1 ? `${extra.qty} × ${extra.name}` : extra.name))].join(' + '),
      cash: stop.cash > 0 ? formatRupees(stop.cash) : '—',
      status: stop.status,
    })),
    footer: t('en', 'desk.man.footer'),
    page: (current, total) => fill('desk.man.page', { page: current, total }),
  };
}

export function todayIso(now = new Date()): string {
  return businessDateIso(now);
}

export function parseDate(value: string | undefined, now = new Date()): string {
  if (value === undefined || value.length === 0) {
    return todayIso(now);
  }
  if (!DATE.test(value)) {
    throw new BadRequestException('date: invalid');
  }
  return value;
}
