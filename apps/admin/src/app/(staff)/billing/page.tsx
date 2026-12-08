'use client';

import { formatPaisa } from '@zk/shared';
import { Stack } from '@zk/ui';
import { useEffect, useState, type FormEvent } from 'react';
import { PageHeader, panel } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

type Invoice = {
  id: string;
  name: string;
  periodStart: string;
  periodEnd: string;
  total: number;
  kind: string;
  carryForward: number;
};

type Adjustment = {
  id: string;
  name: string;
  type: string;
  amount: number;
  reason: string;
  approved: boolean;
};

type Payment = { id: string; name: string; method: string; amount: number; status: string; rider: string };
type Collection = { id: string; rider: string; date: string; amount: number };

type Board = {
  invoices: Invoice[];
  adjustments: Adjustment[];
  customers: { id: string; name: string }[];
  payments: Payment[];
  collections: Collection[];
  riders: { id: string; name: string }[];
};

const inputClass = 'mt-1 h-10 w-full rounded-xl border border-[#E2E9E5] bg-white px-3 text-sm';

export default function BillingPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const canWrite = session?.user.permissions.includes('billing.write') ?? false;
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState('');
  const [date, setDate] = useState('2026-12-14');
  const [remindDate, setRemindDate] = useState('2026-12-07');
  const [method, setMethod] = useState('CASH');
  const [reload, setReload] = useState(0);
  const money = (paisa: number) => formatPaisa(paisa, locale === 'ur' ? 'ur' : 'en');

  useEffect(() => {
    void (async () => {
      const response = await call('/billing');
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok || typeof body !== 'object' || body === null) {
        setError(messageFrom(locale, body));
        return;
      }
      setBoard(body as Board);
    })();
  }, [call, locale, reload]);

  async function send(path: string, payload: unknown): Promise<boolean> {
    setError('');
    const response = await call(path, { method: 'POST', body: JSON.stringify(payload) });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, body));
      return false;
    }
    setReload((value) => value + 1);
    return true;
  }

  async function onPayment(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get('proof');
    let proofBase64: string | undefined;
    let contentType: string | undefined;
    if (file instanceof File && file.size > 0) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (const byte of bytes) {
        binary += String.fromCharCode(byte);
      }
      proofBase64 = btoa(binary);
      contentType = file.type || 'application/octet-stream';
    }
    const payload: {
      customerId: string;
      method: string;
      amount: number;
      riderId?: string;
      date?: string;
      reference?: string;
      proofBase64?: string;
      contentType?: string;
    } = {
      customerId: String(data.get('customerId')),
      method: String(data.get('method')),
      amount: Number(data.get('amount')),
    };
    const riderId = String(data.get('riderId') ?? '');
    const paidOn = String(data.get('date') ?? '');
    const reference = String(data.get('reference') ?? '');
    if (riderId) {
      payload.riderId = riderId;
    }
    if (paidOn) {
      payload.date = paidOn;
    }
    if (reference) {
      payload.reference = reference;
    }
    if (proofBase64 && contentType) {
      payload.proofBase64 = proofBase64;
      payload.contentType = contentType;
    }
    const ok = await send('/billing/payments', payload);
    if (ok) {
      form.reset();
      setMethod('CASH');
    }
  }

  return (
    <Stack>
      <PageHeader title={t('admin.billing.title')} />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {canWrite ? (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void send('/billing/run', { date });
          }}
        >
          <label className="text-sm">
            {t('admin.billing.date')}
            <input className={inputClass} type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
          </label>
          <Button type="submit">{t('admin.billing.run')}</Button>
        </form>
      ) : null}
      {canWrite ? (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void send('/billing/reminders', { date: remindDate });
          }}
        >
          <label className="text-sm">
            {t('admin.billing.reminderDate')}
            <input className={inputClass} type="date" value={remindDate} onChange={(event) => setRemindDate(event.target.value)} required />
          </label>
          <Button type="submit">{t('admin.billing.reminders')}</Button>
        </form>
      ) : null}
      {board && board.invoices.length === 0 ? <p className="text-muted-foreground">{t('admin.billing.empty')}</p> : null}
      <div className={`overflow-x-auto ${panel}`}>
        <table className="w-full text-start text-sm">
          <thead>
            <tr className="border-b">
              <th className="py-2 pe-3">{t('admin.billing.customer')}</th>
              <th className="py-2 pe-3">{t('admin.billing.period')}</th>
              <th className="py-2 pe-3">{t('admin.billing.kind')}</th>
              <th className="py-2 pe-3">{t('admin.billing.carry')}</th>
              <th className="py-2">{t('admin.billing.total')}</th>
            </tr>
          </thead>
          <tbody>
            {board?.invoices.map((invoice) => (
              <tr key={invoice.id} className="border-b">
                <td className="py-2 pe-3">{invoice.name}</td>
                <td className="py-2 pe-3">{invoice.periodStart} – {invoice.periodEnd}</td>
                <td className="py-2 pe-3">{invoice.kind}</td>
                <td className="py-2 pe-3">{money(invoice.carryForward)}</td>
                <td className="py-2">{money(invoice.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canWrite && board ? (
        <form className={`grid gap-2 md:grid-cols-2 ${panel}`} onSubmit={(event) => void onPayment(event)}>
          <h2 className="font-medium md:col-span-2">{t('admin.billing.payment')}</h2>
          <label className="text-sm">
            {t('admin.billing.customer')}
            <select name="customerId" className={inputClass} required defaultValue={board.customers[0]?.id ?? ''}>
              {board.customers.map((customer) => (
                <option key={customer.id} value={customer.id}>{customer.name}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            {t('admin.billing.method')}
            <select name="method" className={inputClass} value={method} onChange={(event) => setMethod(event.target.value)}>
              <option value="CASH">{t('admin.billing.cash')}</option>
              <option value="BANK_TRANSFER">{t('admin.billing.bank')}</option>
              <option value="OTHER">{t('admin.billing.other')}</option>
            </select>
          </label>
          <label className="text-sm">
            {t('admin.billing.amount')}
            <input name="amount" className={inputClass} type="number" min={1} required />
          </label>
          {method === 'CASH' ? (
            <label className="text-sm">
              {t('admin.billing.rider')}
              <select name="riderId" className={inputClass} required defaultValue={board.riders[0]?.id ?? ''}>
                {board.riders.map((rider) => (
                  <option key={rider.id} value={rider.id}>{rider.name}</option>
                ))}
              </select>
            </label>
          ) : null}
          {method === 'CASH' ? (
            <label className="text-sm">
              {t('admin.billing.date')}
              <input name="date" className={inputClass} type="date" required defaultValue="2026-12-14" />
            </label>
          ) : null}
          <label className="text-sm">
            {t('admin.billing.reference')}
            <input name="reference" className={inputClass} />
          </label>
          {method === 'BANK_TRANSFER' ? (
            <label className="text-sm">
              {t('admin.billing.proof')}
              <input name="proof" className={inputClass} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" />
            </label>
          ) : null}
          <Button type="submit">{t('admin.billing.save')}</Button>
        </form>
      ) : null}
      {board && board.payments.length > 0 ? (
        <div className={`overflow-x-auto ${panel}`}>
          <table className="w-full text-start text-sm">
            <thead>
              <tr className="border-b">
                <th className="py-2 pe-3">{t('admin.billing.customer')}</th>
                <th className="py-2 pe-3">{t('admin.billing.method')}</th>
                <th className="py-2 pe-3">{t('admin.billing.rider')}</th>
                <th className="py-2 pe-3">{t('admin.billing.status')}</th>
                <th className="py-2">{t('admin.billing.total')}</th>
              </tr>
            </thead>
            <tbody>
              {board.payments.map((payment) => (
                <tr key={payment.id} className="border-b">
                  <td className="py-2 pe-3">{payment.name}</td>
                  <td className="py-2 pe-3">{payment.method}</td>
                  <td className="py-2 pe-3">{payment.rider}</td>
                  <td className="py-2 pe-3">{payment.status}</td>
                  <td className="py-2">{money(payment.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {board && board.collections.length > 0 ? (
        <div className={`overflow-x-auto ${panel}`}>
          <h2 className="mb-2 font-medium">{t('admin.billing.collection')}</h2>
          <table className="w-full text-start text-sm">
            <thead>
              <tr className="border-b">
                <th className="py-2 pe-3">{t('admin.billing.rider')}</th>
                <th className="py-2 pe-3">{t('admin.billing.date')}</th>
                <th className="py-2">{t('admin.billing.total')}</th>
              </tr>
            </thead>
            <tbody>
              {board.collections.map((collection) => (
                <tr key={collection.id} className="border-b">
                  <td className="py-2 pe-3">{collection.rider}</td>
                  <td className="py-2 pe-3">{collection.date}</td>
                  <td className="py-2">{money(collection.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <section className={panel}>
        <h2 className="mb-2 font-medium">{t('admin.billing.adjustment')}</h2>
        {board?.adjustments.map((row) => (
          <p key={row.id} className="mb-2 text-sm">
            {row.name}: {row.type} {money(row.amount)} — {row.reason}
            {canWrite && !row.approved ? (
              <Button className="ms-2" type="button" onClick={() => void send(`/billing/adjustments/${row.id}/approve`, {})}>{t('admin.billing.approve')}</Button>
            ) : null}
          </p>
        ))}
        {canWrite && board ? (
          <form
            className="grid gap-2 md:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const data = new FormData(form);
              void send('/billing/adjustments', {
                customerId: String(data.get('customerId')),
                type: String(data.get('type')),
                amount: Number(data.get('amount')),
                reason: String(data.get('reason')),
              }).then((ok) => {
                if (ok) {
                  form.reset();
                }
              });
            }}
          >
            <label className="text-sm">
              {t('admin.billing.customer')}
              <select name="customerId" className={inputClass} required defaultValue={board.customers[0]?.id ?? ''}>
                {board.customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>{customer.name}</option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              {t('admin.billing.kind')}
              <select name="type" className={inputClass} defaultValue="DEBIT">
                <option value="DEBIT">{t('admin.billing.debit')}</option>
                <option value="CREDIT">{t('admin.billing.credit')}</option>
              </select>
            </label>
            <label className="text-sm">
              {t('admin.billing.amount')}
              <input name="amount" className={inputClass} type="number" min={1} required />
            </label>
            <label className="text-sm">
              {t('admin.billing.reason')}
              <input name="reason" className={inputClass} required />
            </label>
            <Button type="submit">{t('admin.billing.save')}</Button>
          </form>
        ) : null}
      </section>
      {canWrite && board ? (
        <form
          className={`grid gap-2 md:grid-cols-2 ${panel}`}
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            void send('/billing/credit-notes', {
              invoiceId: String(data.get('invoiceId')),
              amount: Number(data.get('amount')),
              reason: String(data.get('reason')),
            });
          }}
        >
          <h2 className="font-medium md:col-span-2">{t('admin.billing.creditNote')}</h2>
          <label className="text-sm">
            {t('admin.billing.customer')}
            <select name="invoiceId" className={inputClass} required defaultValue={board.invoices.find((row) => row.kind === 'INVOICE')?.id ?? ''}>
              {board.invoices.filter((row) => row.kind === 'INVOICE').map((invoice) => (
                <option key={invoice.id} value={invoice.id}>{invoice.name} {invoice.periodStart}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            {t('admin.billing.amount')}
            <input name="amount" className={inputClass} type="number" min={1} required />
          </label>
          <label className="text-sm md:col-span-2">
            {t('admin.billing.reason')}
            <input name="reason" className={inputClass} required />
          </label>
          <Button type="submit">{t('admin.billing.save')}</Button>
        </form>
      ) : null}
    </Stack>
  );
}
