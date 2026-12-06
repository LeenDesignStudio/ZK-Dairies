'use client';

import { formatPaisa } from '@zk/shared';
import { Stack } from '@zk/ui';
import { useEffect, useState } from 'react';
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

type Board = {
  invoices: Invoice[];
  adjustments: Adjustment[];
  customers: { id: string; name: string }[];
};

const inputClass = 'mt-1 h-9 w-full rounded-md border bg-background px-3';

export default function BillingPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const canWrite = session?.user.permissions.includes('billing.write') ?? false;
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState('');
  const [date, setDate] = useState('2026-12-14');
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

  return (
    <Stack>
      <h1 className="text-2xl font-semibold">{t('admin.billing.title')}</h1>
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
      {board && board.invoices.length === 0 ? <p className="text-muted-foreground">{t('admin.billing.empty')}</p> : null}
      <div className="overflow-x-auto">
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
      <section className="rounded-lg border p-3">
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
          className="grid gap-2 rounded-lg border p-3 md:grid-cols-2"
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
