'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Drawer, Notice, SearchBox, Segmented, SelectField, TextField, buttons, control } from '@/components/kit';
import { documentNumber } from '@/lib/billing';
import { rupeesToPaisa } from '@/lib/money';
import { isoDaysAgo, maskPhone, useAct, useLoad, useWords } from '@/lib/page';

export type Payer = { id: string; name: string; phone: string; billingMode: 'INVOICE' | 'WALLET'; invoices: { id: string; number: number; left: number }[] };

/** Finds a customer by name or phone. With `presetId` it opens on that customer. */
function PayerPicker({ presetId, picked, onPick }: { presetId?: string; picked: Payer | null; onPick: (payer: Payer | null) => void }) {
  const { w } = useWords();
  const [query, setQuery] = useState('');
  const [typed, setTyped] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(typed.trim()), 250);
    return () => clearTimeout(timer);
  }, [typed]);
  const found = useLoad<Payer[]>(query.length >= 2 ? `/billing/payers?q=${encodeURIComponent(query)}` : null);
  const preset = useLoad<Payer[]>(presetId && !picked ? `/billing/payers?id=${encodeURIComponent(presetId)}` : null);
  useEffect(() => {
    const match = preset.data?.find((row) => row.id === presetId);
    if (match) {
      onPick(match);
    }
  }, [preset.data, presetId, onPick]);

  if (picked) {
    return (
      <div>
        <span className="mb-1.5 block text-xs font-semibold text-[#0E2218]">{w('desk.pay.customer')}</span>
        <div className="flex items-center justify-between rounded-[10px] border border-[#CCD6D0] px-3 py-2.5 text-sm">
          <span>
            <span className="font-semibold text-[#0E2218]">{picked.name}</span>
            <span className="text-[#4A5A52]"> · {maskPhone(picked.phone)}</span>
          </span>
          <button type="button" className={buttons.link} onClick={() => onPick(null)}>{w('desk.pay.change')}</button>
        </div>
      </div>
    );
  }
  return (
    <div>
      <span className="mb-1.5 block text-xs font-semibold text-[#0E2218]">{w('desk.pay.customer')}</span>
      <SearchBox label={w('desk.pay.customerSearch')} value={typed} onChange={setTyped} />
      {query.length >= 2 && found.data ? (
        <ul className="mt-2 max-h-56 overflow-y-auto rounded-[10px] border border-[#E2E9E5]">
          {found.data.length === 0 ? <li className="px-3 py-2.5 text-sm text-[#4A5A52]">{w('desk.pay.noMatch')}</li> : null}
          {found.data.map((row) => (
            <li key={row.id}>
              <button type="button" className="w-full px-3 py-2.5 text-start text-sm hover:bg-[#F6F8F7]" onClick={() => onPick(row)}>
                <span className="font-semibold text-[#0E2218]">{row.name}</span>
                <span className="text-[#4A5A52]"> · {maskPhone(row.phone)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

type Method = 'CASH' | 'BANK_TRANSFER' | 'OTHER';

export function PaymentDrawer({ open, presetCustomer, presetInvoice, riders, onClose, onSaved }: {
  open: boolean;
  presetCustomer?: string;
  presetInvoice?: string;
  riders: readonly { id: string; name: string }[];
  onClose: () => void;
  onSaved: (text: string) => void;
}) {
  const { w, money } = useWords();
  const { busy, error, setError, act } = useAct();
  const [payer, setPayer] = useState<Payer | null>(null);
  const [invoiceId, setInvoiceId] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(isoDaysAgo(0));
  const [method, setMethod] = useState<Method>('CASH');
  const [riderId, setRiderId] = useState('');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!open) {
      setPayer(null);
      setAmount('');
      setReference('');
      setNote('');
      setError('');
    }
  }, [open, setError]);
  useEffect(() => {
    const chosen = payer?.invoices.find((row) => row.id === presetInvoice);
    setInvoiceId(chosen ? chosen.id : '');
    const owed = chosen?.left ?? payer?.invoices.reduce((sum, row) => sum + row.left, 0) ?? 0;
    setAmount(owed > 0 ? String(owed / 100) : '');
  }, [payer, presetInvoice]);

  const paisa = rupeesToPaisa(amount);
  const amountOk = paisa !== null && paisa > 0;
  const save = async () => {
    if (!payer || paisa === null) {
      return;
    }
    const details = [reference.trim(), note.trim()].filter(Boolean).join(' · ');
    const saved = await act('POST', '/billing/payments', {
      customerId: payer.id,
      method,
      amount: paisa,
      date,
      ...(invoiceId ? { invoiceId } : {}),
      ...(method === 'CASH' && riderId ? { riderId } : {}),
      ...(details ? { reference: details.slice(0, 200) } : {}),
    });
    if (saved) {
      onSaved(w('desk.pay.saved', { amount: money(paisa), name: payer.name }));
    }
  };

  return (
    <Drawer
      open={open}
      title={w('desk.pay.title')}
      closeLabel={w('desk.pay.cancel')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={buttons.secondary} onClick={onClose}>{w('desk.pay.cancel')}</button>
          <button type="button" className={buttons.primary} disabled={busy || !payer || !amountOk} onClick={() => void save()}>{w('desk.pay.save')}</button>
        </>
      }
    >
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <PayerPicker presetId={presetCustomer} picked={payer} onPick={setPayer} />
      {payer ? (
        <>
          <SelectField
            label={w('desk.pay.applyTo')}
            value={invoiceId}
            onChange={(event) => {
              setInvoiceId(event.target.value);
              const left = payer.invoices.find((row) => row.id === event.target.value)?.left;
              if (left) {
                setAmount(String(left / 100));
              }
            }}
            options={[
              { value: '', label: w('desk.pay.oldest') },
              ...payer.invoices.map((row) => ({ value: row.id, label: w('desk.pay.invoiceLeft', { number: documentNumber('INVOICE', row.number), amount: money(row.left) }) })),
            ]}
          />
          <div className="grid grid-cols-2 gap-3">
            <TextField label={w('desk.pay.amount')} inputMode="decimal" value={amount} aria-invalid={amount !== '' && !amountOk} hint={amount !== '' && !amountOk ? w('desk.pay.amountBad') : undefined} onChange={(event) => setAmount(event.target.value)} />
            <TextField label={w('desk.pay.date')} type="date" max={isoDaysAgo(0)} value={date} onChange={(event) => setDate(event.target.value)} />
          </div>
          <Segmented
            label={w('desk.pay.method')}
            value={method}
            onChange={setMethod}
            options={[
              { value: 'CASH', label: w('desk.pay.cash') },
              { value: 'BANK_TRANSFER', label: w('desk.pay.bank') },
              { value: 'OTHER', label: w('desk.pay.other') },
            ]}
          />
          {method === 'CASH' ? (
            <SelectField label={w('desk.pay.rider')} value={riderId} onChange={(event) => setRiderId(event.target.value)} options={[{ value: '', label: w('desk.pay.office') }, ...riders.map((rider) => ({ value: rider.id, label: rider.name }))]} />
          ) : null}
          {method === 'BANK_TRANSFER' ? <TextField label={w('desk.pay.reference')} maxLength={80} value={reference} onChange={(event) => setReference(event.target.value)} /> : null}
          <TextField label={w('desk.pay.note')} placeholder={w('desk.pay.notePlaceholder')} maxLength={110} value={note} onChange={(event) => setNote(event.target.value)} />
        </>
      ) : null}
    </Drawer>
  );
}

export function CreditDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { w, money } = useWords();
  const [payer, setPayer] = useState<Payer | null>(null);
  useEffect(() => {
    if (!open) {
      setPayer(null);
    }
  }, [open]);
  return (
    <Drawer open={open} title={w('desk.cn.title')} lead={w('desk.cn.lead')} closeLabel={w('desk.pay.cancel')} onClose={onClose}>
      <PayerPicker picked={payer} onPick={setPayer} />
      {payer ? (
        payer.invoices.length === 0 ? (
          <p className="text-sm text-[#4A5A52]">{w('desk.cn.none')}</p>
        ) : (
          <ul className="space-y-2">
            {payer.invoices.map((row) => (
              <li key={row.id}>
                <Link href={`/billing/${row.id}`} className="flex items-center justify-between rounded-[10px] border border-[#E2E9E5] px-3 py-2.5 text-sm hover:bg-[#F6F8F7]">
                  <span className="font-semibold text-[#0E2218]">{w('desk.cn.open', { number: documentNumber('INVOICE', row.number) })}</span>
                  <span className="text-[#4A5A52]">{w('desk.cn.left', { amount: money(row.left) })}</span>
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </Drawer>
  );
}

type Preview = { period: { start: string; end: string }; invoices: { customerId: string; name: string; lines: number; total: number; carryForward: number }[]; total: number; statements: number; duplicates: number };

export function RunDrawer({ open, canRun, onClose, onDone }: { open: boolean; canRun: boolean; onClose: () => void; onDone: (text: string) => void }) {
  const { w, money, number, day } = useWords();
  const [date, setDate] = useState(isoDaysAgo(0));
  const preview = useLoad<Preview>(open ? `/billing/preview?date=${date}` : null);
  const { busy, error, act } = useAct();
  const run = async () => {
    const done = await act<{ created: number; sent: number }>('POST', '/billing/run', { date });
    if (done) {
      onDone(w('desk.run.done', { created: number(done.created), sent: number(done.sent) }));
    }
  };
  const data = preview.data;
  return (
    <Drawer
      open={open}
      title={w('desk.run.title')}
      lead={w('desk.run.lead')}
      closeLabel={w('desk.run.close')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={buttons.secondary} onClick={onClose}>{w('desk.run.close')}</button>
          {canRun ? <button type="button" className={buttons.primary} disabled={busy || !data || data.invoices.length === 0} onClick={() => void run()}>{w('desk.run.go')}</button> : null}
        </>
      }
    >
      {error || preview.error ? <Notice tone="danger">{error || preview.error}</Notice> : null}
      <label className="block">
        <span className="mb-1.5 block text-xs font-semibold text-[#0E2218]">{w('desk.run.date')}</span>
        <input type="date" className={control} value={date} onChange={(event) => setDate(event.target.value)} />
      </label>
      {data ? (
        <>
          <div className="rounded-[10px] bg-[#F6F8F7] px-3 py-2.5 text-sm">
            <p className="font-semibold text-[#0E2218]">{w('desk.run.week', { from: day(data.period.start), to: day(data.period.end) })}</p>
            <p className="text-[#4A5A52]">{w('desk.run.summary', { count: number(data.invoices.length), total: money(data.total) })}</p>
            {data.statements > 0 ? <p className="text-[#4A5A52]">{w('desk.run.statements', { count: number(data.statements) })}</p> : null}
            {data.duplicates > 0 ? <p className="text-[#4A5A52]">{w('desk.run.duplicates', { count: number(data.duplicates) })}</p> : null}
          </div>
          {data.invoices.length === 0 ? <p className="text-sm text-[#4A5A52]">{w('desk.run.empty')}</p> : null}
          <ul className="divide-y divide-[#F1F4F2] text-sm">
            {data.invoices.map((row) => (
              <li key={row.customerId} className="flex justify-between gap-3 py-2">
                <span>
                  <span className="font-semibold text-[#0E2218]">{row.name}</span>
                  <span className="text-[#4A5A52]"> · {w('desk.run.lines', { count: row.lines })}</span>
                </span>
                <span className="tabular-nums text-[#0E2218]">{money(row.total)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </Drawer>
  );
}
