'use client';

import { formatPaisa } from '@zk/shared';
import { Stack } from '@zk/ui';
import { useState } from 'react';
import { PageHeader, Panel, StatCard } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { rupeesToPaisa } from '@/lib/money';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

const box = 'h-10 w-full rounded-xl border border-[#E4E7EE] bg-white px-3 text-sm';

type WalletRow = { id: string; name: string; phone: string; balance: number; status: string };
type Wallet = WalletRow & {
  entries: { id: string; amount: number; type: string; at: string }[];
  approvals: { id: string; kind: string; status: string; amount: number | null; reason: string; requestedBy: string }[];
  refunds: { id: string; amount: number; status: string; reason: string; dispute: boolean }[];
};
type Hit = { ref: string; flag: string; fileAmount: number | null; recordedAmount: number | null };

export default function WalletPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const money = (paisa: number) => formatPaisa(paisa, locale === 'ur' ? 'ur' : 'en');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<WalletRow[]>([]);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [dispute, setDispute] = useState(false);
  const [csv, setCsv] = useState('gatewayRef,amount\n');
  const [hits, setHits] = useState<Hit[]>([]);
  const [error, setError] = useState('');
  const canWrite = session?.user.permissions.includes('billing.write') ?? false;

  async function search(): Promise<void> {
    const response = await call(`/ops/wallets?q=${encodeURIComponent(query)}`);
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(body)) {
      setError(messageFrom(locale, body));
      return;
    }
    setError('');
    setRows(body as WalletRow[]);
  }

  async function open(id: string): Promise<void> {
    const response = await call(`/ops/wallets/${id}`);
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok || typeof body !== 'object' || body === null) {
      setError(messageFrom(locale, body));
      return;
    }
    setError('');
    setWallet(body as Wallet);
  }

  async function post(path: string, body: unknown): Promise<void> {
    const response = await call(path, { method: 'POST', body: JSON.stringify(body) });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, payload));
      return;
    }
    setError('');
    if (wallet) {
      await open(wallet.id);
    }
  }

  async function settle(): Promise<void> {
    const response = await call('/ops/settlements', { method: 'POST', body: JSON.stringify({ csv }) });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok || typeof payload !== 'object' || payload === null || !('hits' in payload) || !Array.isArray(payload.hits)) {
      setError(messageFrom(locale, payload));
      return;
    }
    setError('');
    setHits(payload.hits as Hit[]);
  }

  const paisa = rupeesToPaisa(amount);

  return (
    <Stack>
      <PageHeader title={t('admin.nav.wallet')} />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <form className="flex max-w-xl gap-2" onSubmit={(event) => { event.preventDefault(); void search(); }}>
        <input className={box} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('admin.ops.search')} />
        <Button type="submit">{t('admin.ops.search')}</Button>
      </form>
      <div className="flex flex-wrap gap-2">
        {rows.map((row) => (
          <Button key={row.id} variant="outline" onClick={() => void open(row.id)}>{row.name} · {money(row.balance)}</Button>
        ))}
      </div>
      {wallet ? (
        <>
          <div className="flex flex-wrap gap-3">
            <StatCard label={wallet.name} value={money(wallet.balance)} />
            <StatCard label={wallet.phone} value={wallet.status} />
          </div>
          <Panel title={t('admin.ops.walletLedger')}>
            {wallet.entries.length === 0 ? <p className="text-sm text-[#64748B]">{t('admin.ops.empty')}</p> : null}
            {wallet.entries.map((entry) => (
              <p key={entry.id} className="text-sm">{entry.at.slice(0, 16).replace('T', ' ')} · {entry.type} · {money(entry.amount)}</p>
            ))}
          </Panel>
          {canWrite ? (
            <Panel title={t('admin.ops.adjust')}>
              <div className="grid max-w-md gap-2">
                <input className={box} value={amount} onChange={(event) => setAmount(event.target.value)} placeholder={t('admin.ops.amount')} />
                <input className={box} value={reason} onChange={(event) => setReason(event.target.value)} placeholder={t('admin.ops.reason')} />
                <div className="flex flex-wrap gap-2">
                  <Button disabled={paisa === null || paisa === 0 || reason.trim().length === 0} onClick={() => void post(`/ops/wallets/${wallet.id}/adjustments`, { amount: paisa, reason })}>{t('admin.ops.adjust')}</Button>
                  <Button disabled={paisa === null || paisa < 1 || reason.trim().length === 0} onClick={() => void post(`/ops/wallets/${wallet.id}/refunds`, { amount: paisa, reason, dispute })}>{dispute ? t('admin.ops.dispute') : t('admin.ops.refund')}</Button>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={dispute} onChange={(event) => setDispute(event.target.checked)} />
                  {t('admin.ops.dispute')}
                </label>
              </div>
            </Panel>
          ) : null}
          <Panel title={t('admin.ops.approve')}>
            {wallet.approvals.length === 0 ? <p className="text-sm text-[#64748B]">{t('admin.ops.empty')}</p> : null}
            {wallet.approvals.map((approval) => (
              <div key={approval.id} className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                <span>{approval.kind} · {approval.status} · {approval.amount === null ? '' : money(approval.amount)} · {approval.reason}</span>
                {canWrite && approval.status === 'PENDING' ? (
                  <>
                    <Button onClick={() => void post(`/ops/approvals/${approval.id}`, { decision: 'approve' })}>{t('admin.ops.approve')}</Button>
                    <Button variant="outline" onClick={() => void post(`/ops/approvals/${approval.id}`, { decision: 'reject' })}>{t('admin.ops.reject')}</Button>
                  </>
                ) : null}
              </div>
            ))}
          </Panel>
        </>
      ) : null}
      {canWrite ? (
        <Panel title={t('admin.ops.settlement')}>
          <textarea className="min-h-28 w-full rounded-xl border border-[#E4E7EE] p-3 text-sm" value={csv} onChange={(event) => setCsv(event.target.value)} />
          <Button className="mt-2" onClick={() => void settle()}>{t('admin.ops.settlement')}</Button>
          {hits.map((hit) => (
            <p key={`${hit.ref}-${hit.flag}`} className="mt-2 text-sm">{hit.ref} · {hit.flag} · {hit.fileAmount ?? ''} · {hit.recordedAmount ?? ''}</p>
          ))}
        </Panel>
      ) : null}
    </Stack>
  );
}
