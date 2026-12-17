import { t } from '@zk/i18n';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { ApiError } from './api';
import { cashKey, recordCash } from './cash';
import type { Stop } from './day';
import { changeDraft, draftOf, dropDraft, proofBody } from './draft';
import { useLocale } from './locale';
import { useRun } from './run';
import { paisaOf } from './text';

/** Sends the delivery and any cash the rider took, then moves on. */
export function useDeliver(stop: Stop | null): { deliver: () => void; busy: boolean; error: string; setError: (text: string) => void } {
  const router = useRouter();
  const { locale } = useLocale();
  const { act } = useRun();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (target: Stop) => {
    const draft = draftOf(target.id);
    const proof = proofBody(draft);
    const typed = draft.cash.trim();
    const cash = typed.length === 0 ? 0 : paisaOf(typed);
    if (!proof) {
      return;
    }
    if (cash === null) {
      setError(t(locale, 'run.cash.bad'));
      return;
    }
    const kind = target.wallet === null ? 'INVOICE' : 'WALLET';
    const takeCash = () => recordCash(act, { customerId: target.customerId, name: target.name, amount: cash, kind, key: cashKey(), stopId: target.id });
    // Wallet cash goes in first, because it can be what pays for this delivery. Once saved it leaves the draft, so a second try cannot add it twice.
    const prepaid = kind === 'WALLET' && cash > 0;
    if (prepaid) {
      await takeCash();
      changeDraft(target.id, { cash: '', receipt: true });
    }
    await act(
      `/run/stops/${target.id}/deliver`,
      { ...proof, at: new Date().toISOString(), ...(draft.qty === null ? {} : { qty: draft.qty }) },
      { action: 'DELIVER', name: target.name, extra: draft.kind, stopId: target.id },
    );
    const receipt = prepaid || draft.receipt;
    dropDraft(target.id);
    if (kind === 'WALLET' || cash === 0) {
      if (receipt) {
        router.replace('/received' as Href);
      } else {
        router.dismissTo('/route' as Href);
      }
      return;
    }
    try {
      await takeCash();
      router.replace('/received' as Href);
    } catch {
      // The delivery is in. The cash screen opens with the same amount, so it is not forgotten.
      router.replace({ pathname: '/cash', params: { customer: target.customerId, amount: typed, kind } } as unknown as Href);
    }
  };

  const deliver = () => {
    if (!stop || busy) {
      return;
    }
    setBusy(true);
    setError('');
    void run(stop)
      .catch((caught: unknown) => setError(caught instanceof ApiError && caught.message ? caught.message : t(locale, 'run.error')))
      .finally(() => setBusy(false));
  };

  return { deliver, busy, error, setError };
}
