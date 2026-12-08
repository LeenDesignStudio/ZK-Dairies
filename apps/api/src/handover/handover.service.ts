import { Inject, Injectable } from '@nestjs/common';
import { PrismaClient } from '@zk/db';
import { handoverFile, type HandoverFile } from './export.js';

function day(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function stamp(value: Date): string {
  return value.toISOString();
}

@Injectable()
export class HandoverService {
  constructor(@Inject(PrismaClient) private readonly prisma: PrismaClient) {}

  async exportBooks(now = new Date()): Promise<HandoverFile> {
    const [zones, products, customers, addresses, subscriptions, riders, deliveries, invoices, payments, wallets, ledger, topUps] =
      await Promise.all([
        this.prisma.zone.findMany({ orderBy: { name: 'asc' } }),
        this.prisma.product.findMany({ orderBy: { name: 'asc' } }),
        this.prisma.customer.findMany({
          orderBy: { name: 'asc' },
          select: { id: true, name: true, phone: true, language: true, status: true, whatsappOptIn: true },
        }),
        this.prisma.address.findMany({
          orderBy: { id: 'asc' },
          select: { id: true, customerId: true, label: true, text: true, lat: true, lng: true, zoneId: true, instructions: true },
        }),
        this.prisma.subscription.findMany({
          orderBy: { id: 'asc' },
          select: {
            id: true,
            customerId: true,
            addressId: true,
            productId: true,
            qtyPerDay: true,
            slot: true,
            startDate: true,
            status: true,
          },
        }),
        this.prisma.rider.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, phone: true, active: true } }),
        this.prisma.delivery.findMany({
          orderBy: { date: 'asc' },
          select: {
            id: true,
            subscriptionId: true,
            date: true,
            slot: true,
            qty: true,
            status: true,
            zoneId: true,
            riderId: true,
            unitPrice: true,
          },
        }),
        this.prisma.invoice.findMany({
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            customerId: true,
            periodStart: true,
            periodEnd: true,
            total: true,
            status: true,
            kind: true,
            carryForward: true,
            issuedAt: true,
          },
        }),
        this.prisma.payment.findMany({
          orderBy: { createdAt: 'asc' },
          select: { id: true, customerId: true, invoiceId: true, method: true, amount: true, reference: true, status: true, createdAt: true },
        }),
        this.prisma.wallet.findMany({
          orderBy: { id: 'asc' },
          select: { id: true, customerId: true, balance: true, minBalance: true, creditLimit: true, status: true },
        }),
        this.prisma.ledgerEntry.findMany({
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            amount: true,
            type: true,
            refType: true,
            refId: true,
            createdAt: true,
            wallet: { select: { customerId: true } },
          },
        }),
        this.prisma.topUp.findMany({
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            amount: true,
            gateway: true,
            status: true,
            createdAt: true,
            wallet: { select: { customerId: true } },
          },
        }),
      ]);

    return handoverFile({
      exportedAt: stamp(now),
      zones: zones.map((zone) => ({
        id: zone.id,
        name: zone.name,
        active: zone.active,
        slots: zone.slots,
        minBalance: zone.minBalance,
        polygon: zone.polygon,
      })),
      products: products.map((product) => ({
        id: product.id,
        name: product.name,
        unit: product.unit,
        price: product.price,
        active: product.active,
        addon: product.addon,
      })),
      customers,
      addresses: addresses.map((address) => ({
        id: address.id,
        customerId: address.customerId,
        label: address.label,
        text: address.text,
        lat: address.lat.toString(),
        lng: address.lng.toString(),
        zoneId: address.zoneId,
        instructions: address.instructions,
      })),
      subscriptions: subscriptions.map((subscription) => ({
        ...subscription,
        startDate: day(subscription.startDate),
      })),
      riders,
      deliveries: deliveries.map((delivery) => ({ ...delivery, date: day(delivery.date) })),
      invoices: invoices.map((invoice) => ({
        ...invoice,
        periodStart: day(invoice.periodStart),
        periodEnd: day(invoice.periodEnd),
        issuedAt: invoice.issuedAt ? stamp(invoice.issuedAt) : null,
      })),
      payments: payments.map((payment) => ({ ...payment, createdAt: stamp(payment.createdAt) })),
      wallets,
      ledger: ledger.map((entry) => ({
        id: entry.id,
        customerId: entry.wallet.customerId,
        amount: entry.amount,
        type: entry.type,
        refType: entry.refType,
        refId: entry.refId,
        createdAt: stamp(entry.createdAt),
      })),
      topUps: topUps.map((topUp) => ({
        id: topUp.id,
        customerId: topUp.wallet.customerId,
        amount: topUp.amount,
        gateway: topUp.gateway,
        status: topUp.status,
        createdAt: stamp(topUp.createdAt),
      })),
    });
  }
}
