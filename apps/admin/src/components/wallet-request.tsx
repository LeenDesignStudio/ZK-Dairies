'use client';

import { useState } from 'react';
import { Dialog } from '@/components/dialog';
import { Notice, Segmented, TextField, buttons } from '@/components/kit';
import { rupeesToPaisa } from '@/lib/money';
import { useAct, useLoad, useWords } from '@/lib/page';

type Found = { id: string; name: string; balance: number };
type Kind = 'credit' | 'debit' | 'refund';

/** Asks for a change to a wallet. Nothing moves until someone else approves it. */
export function WalletRequest({ wallet, onClose, onSent }: { wallet?: Found; onClose: () => void; onSent: () => void }) {
  const { w, money } = useWords();
  const { busy, error, setError, act } = useAct();
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<Found | null>(wallet ?? null);
  const [kind, setKind] = useState<Kind>('credit');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const found = useLoad<Found[]>(!picked && search.trim().length >= 2 ? `/ops/wallets?q=${encodeURIComponent(search.trim())}` : null);

  const send = async () => {
    const paisa = rupeesToPaisa(amount);
    if (!picked || paisa === null || paisa <= 0) {
      setError(w('ops.wallet.badAmount'));
      return;
    }
    const path = `/ops/wallets/${picked.id}/${kind === 'refund' ? 'refunds' : 'adjustments'}`;
    if (await act('POST', path, { amount: kind === 'debit' ? -paisa : paisa, reason: reason.trim() })) {
      onSent();
    }
  };

  return (
    <Dialog
      title={w('ops.wallet.new')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={buttons.secondary} onClick={onClose}>{w('ops.cancel')}</button>
          <button type="button" className={buttons.primary} disabled={busy || !picked || !amount.trim() || !reason.trim()} onClick={() => void send()}>{w('ops.wallet.send')}</button>
        </>
      }
    >
      {picked ? (
        <div className="flex items-center justify-between gap-3 rounded-[10px] bg-[#F1F4F2] px-3 py-2.5 text-sm">
          <span className="font-semibold">{picked.name} · {money(picked.balance)}</span>
          {wallet ? null : <button type="button" className={buttons.link} onClick={() => setPicked(null)}>{w('ops.wallet.change')}</button>}
        </div>
      ) : (
        <div>
          <TextField label={w('ops.customer')} placeholder={w('ops.wallet.find')} value={search} onChange={(event) => setSearch(event.target.value)} autoFocus />
          <ul className="mt-2 max-h-52 overflow-y-auto">
            {(found.data ?? []).map((row) => (
              <li key={row.id}>
                <button type="button" className="flex w-full justify-between rounded-lg px-3 py-2 text-sm hover:bg-[#F1F4F2]" onClick={() => setPicked(row)}>
                  <span>{row.name}</span>
                  <span className="text-[#4A5A52]">{money(row.balance)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Segmented<Kind>
        label={w('ops.wallet.kind')}
        options={[
          { value: 'credit', label: w('ops.wallet.credit') },
          { value: 'debit', label: w('ops.wallet.debit') },
          { value: 'refund', label: w('ops.wallet.refund') },
        ]}
        value={kind}
        onChange={setKind}
      />
      <TextField label={w('ops.amountPkr')} inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
      <TextField label={w('ops.reason')} maxLength={200} value={reason} onChange={(event) => setReason(event.target.value)} />
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </Dialog>
  );
}
