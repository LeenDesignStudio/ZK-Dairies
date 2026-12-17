'use client';

import { useState } from 'react';
import { Dialog } from '@/components/dialog';
import { Labeled, Notice, Segmented, TextField, Toggle, buttons } from '@/components/kit';
import type { Customer360 } from '@/lib/customer';
import { useAct, useWords } from '@/lib/page';

type Props = { customer: Customer360; onClose: () => void; onDone: () => void };

export function PauseDialog({ customer, onClose, onDone }: Props) {
  const { w, day } = useWords();
  const { busy, error, act } = useAct();
  const [from, setFrom] = useState(customer.pausable);
  const [to, setTo] = useState(customer.pausable);
  const save = async () => {
    if (await act('POST', `/ops/customers/${customer.id}/pause`, { from, to })) {
      onDone();
    }
  };
  return (
    <Dialog
      title={w('ops.cust.pauseTitle')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={buttons.secondary} onClick={onClose}>{w('ops.cancel')}</button>
          <button type="button" className={buttons.primary} disabled={busy || !from || !to || from > to} onClick={() => void save()}>{w('ops.cust.pause')}</button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <TextField label={w('ops.cust.pauseFrom')} type="date" min={customer.pausable} value={from} onChange={(event) => setFrom(event.target.value)} />
        <TextField label={w('ops.cust.pauseTo')} type="date" min={from || customer.pausable} value={to} onChange={(event) => setTo(event.target.value)} />
      </div>
      <p className="text-sm text-[#4A5A52]">{w('ops.cust.pauseHint', { date: day(customer.pausable, true) })}</p>
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </Dialog>
  );
}

export function EditCustomer({ customer, onClose, onDone }: Props) {
  const { w } = useWords();
  const { busy, error, act } = useAct();
  const address = customer.addresses[0];
  const [name, setName] = useState(customer.name);
  const [language, setLanguage] = useState(customer.language);
  const [optIn, setOptIn] = useState(customer.whatsappOptIn);
  const [text, setText] = useState(address?.text ?? '');
  const [instructions, setInstructions] = useState(address?.instructions ?? '');
  const save = async () => {
    const changed = address && (text.trim() !== address.text || instructions.trim() !== address.instructions);
    const body = { name: name.trim(), language, whatsappOptIn: optIn, ...(changed ? { address: { id: address.id, text: text.trim(), instructions: instructions.trim() } } : {}) };
    if (await act('PATCH', `/ops/customers/${customer.id}`, body)) {
      onDone();
    }
  };
  return (
    <Dialog
      title={w('ops.cust.editTitle')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={buttons.secondary} onClick={onClose}>{w('ops.cancel')}</button>
          <button type="button" className={buttons.primary} disabled={busy || name.trim().length < 2} onClick={() => void save()}>{w('ops.save')}</button>
        </>
      }
    >
      <TextField label={w('ops.name')} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
      <Labeled label={w('ops.cust.language')}>
        <Segmented<'EN' | 'UR'> options={[{ value: 'EN', label: w('ops.seg.v.EN') }, { value: 'UR', label: w('ops.seg.v.UR') }]} value={language} onChange={setLanguage} />
      </Labeled>
      {address ? (
        <>
          <TextField label={w('ops.cust.address')} maxLength={200} value={text} onChange={(event) => setText(event.target.value)} />
          <TextField label={w('ops.cust.instructions')} maxLength={300} value={instructions} onChange={(event) => setInstructions(event.target.value)} />
        </>
      ) : null}
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-[#0E2218]">{w('ops.cust.optIn')}</span>
        <Toggle label={w('ops.cust.optIn')} checked={optIn} onChange={setOptIn} />
      </div>
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </Dialog>
  );
}
