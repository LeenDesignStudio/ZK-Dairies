'use client';

import { formatPaisa } from '@zk/shared';
import { Stack } from '@zk/ui';
import { useEffect, useState } from 'react';
import { PageHeader, Panel } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { rupeesToPaisa } from '@/lib/money';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

const box = 'h-10 w-full rounded-xl border border-[#E4E7EE] bg-white px-3 text-sm';

type Promo = { id: string; code: string; kind: 'PERCENT' | 'FIXED'; amount: number; active: boolean };
type Rule = { id: string; name: string; everyN: number; creditAmount: number; active: boolean };
type Review = { id: string; kind: string; amount: number; reason: string; status: string };
type Settings = { cashbackPercent: number; referralPaisa: number };

export default function PromotionsPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const money = (paisa: number) => formatPaisa(paisa, locale === 'ur' ? 'ur' : 'en');
  const canWrite = session?.user.permissions.includes('billing.write') ?? false;
  const [promos, setPromos] = useState<Promo[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [settings, setSettings] = useState<Settings>({ cashbackPercent: 0, referralPaisa: 0 });
  const [code, setCode] = useState('');
  const [kind, setKind] = useState<'PERCENT' | 'FIXED'>('PERCENT');
  const [amount, setAmount] = useState('');
  const [ruleName, setRuleName] = useState('');
  const [everyN, setEveryN] = useState('10');
  const [credit, setCredit] = useState('');
  const [cashback, setCashback] = useState('0');
  const [referral, setReferral] = useState('0');
  const [error, setError] = useState('');

  async function load(): Promise<void> {
    const [promoRes, ruleRes, reviewRes, settingRes] = await Promise.all([
      call('/promos'),
      call('/loyalty/rules'),
      call('/rewards/reviews'),
      call('/rewards/settings'),
    ]);
    const promoBody: unknown = await promoRes.json().catch(() => null);
    const ruleBody: unknown = await ruleRes.json().catch(() => null);
    const reviewBody: unknown = await reviewRes.json().catch(() => null);
    const settingBody: unknown = await settingRes.json().catch(() => null);
    if (!promoRes.ok || !ruleRes.ok || !reviewRes.ok || !settingRes.ok) {
      setError(messageFrom(locale, promoBody));
      return;
    }
    setError('');
    setPromos(Array.isArray(promoBody) ? (promoBody as Promo[]) : []);
    setRules(Array.isArray(ruleBody) ? (ruleBody as Rule[]) : []);
    setReviews(Array.isArray(reviewBody) ? (reviewBody as Review[]) : []);
    if (isSettings(settingBody)) {
      setSettings(settingBody);
      setCashback(String(settingBody.cashbackPercent));
      setReferral(String(settingBody.referralPaisa / 100));
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function send(path: string, method: 'POST' | 'PATCH', body: unknown): Promise<void> {
    const response = await call(path, { method, body: JSON.stringify(body) });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, payload));
      return;
    }
    await load();
  }

  const percent = Number(amount);
  const promoAmount = kind === 'PERCENT' ? (Number.isInteger(percent) ? percent : null) : rupeesToPaisa(amount);
  const creditPaisa = rupeesToPaisa(credit);
  const referralPaisa = rupeesToPaisa(referral);

  return (
    <Stack>
      <PageHeader title={t('admin.nav.promotions')} />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Panel title={t('admin.ops.promo')}>
        {promos.map((promo) => (
          <div key={promo.id} className="mb-2 flex flex-wrap items-center gap-2 text-sm">
            <span>{promo.code} · {promo.kind} · {promo.kind === 'FIXED' ? money(promo.amount) : `${promo.amount}%`} · {promo.active ? t('admin.ops.active') : ''}</span>
            {canWrite ? <Button variant="outline" onClick={() => void send(`/promos/${promo.id}`, 'PATCH', { active: !promo.active })}>{t('admin.ops.active')}</Button> : null}
          </div>
        ))}
        {canWrite ? (
          <div className="mt-3 grid max-w-md gap-2">
            <input className={box} value={code} onChange={(event) => setCode(event.target.value)} placeholder={t('admin.ops.promo')} />
            <select className={box} value={kind} onChange={(event) => setKind(event.target.value === 'FIXED' ? 'FIXED' : 'PERCENT')}>
              <option value="PERCENT">PERCENT</option>
              <option value="FIXED">FIXED</option>
            </select>
            <input className={box} value={amount} onChange={(event) => setAmount(event.target.value)} placeholder={kind === 'PERCENT' ? t('admin.ops.cashback') : t('admin.ops.amount')} />
            <Button disabled={!/^[A-Za-z0-9]{3,20}$/.test(code) || promoAmount === null || promoAmount < 1} onClick={() => void send('/promos', 'POST', { code, kind, amount: promoAmount })}>{t('admin.ops.save')}</Button>
          </div>
        ) : null}
      </Panel>
      <Panel title={t('admin.ops.loyalty')}>
        {rules.map((rule) => (
          <p key={rule.id} className="text-sm">{rule.name} · {rule.everyN} · {money(rule.creditAmount)} · {rule.active ? t('admin.ops.active') : ''}</p>
        ))}
        {canWrite ? (
          <div className="mt-3 grid max-w-md gap-2">
            <input className={box} value={ruleName} onChange={(event) => setRuleName(event.target.value)} placeholder={t('admin.ops.name')} />
            <input className={box} value={everyN} onChange={(event) => setEveryN(event.target.value)} placeholder={t('admin.ops.loyalty')} />
            <input className={box} value={credit} onChange={(event) => setCredit(event.target.value)} placeholder={t('admin.ops.amount')} />
            <Button disabled={ruleName.trim().length === 0 || !Number.isInteger(Number(everyN)) || creditPaisa === null || creditPaisa < 1} onClick={() => void send('/loyalty/rules', 'POST', { name: ruleName, everyN: Number(everyN), creditAmount: creditPaisa })}>{t('admin.ops.save')}</Button>
          </div>
        ) : null}
      </Panel>
      <Panel title={t('admin.ops.cashback')}>
        <p className="text-sm">{settings.cashbackPercent}% · {money(settings.referralPaisa)}</p>
        {canWrite ? (
          <div className="mt-3 grid max-w-md gap-2">
            <input className={box} value={cashback} onChange={(event) => setCashback(event.target.value)} placeholder={t('admin.ops.cashback')} />
            <input className={box} value={referral} onChange={(event) => setReferral(event.target.value)} placeholder={t('admin.ops.referral')} />
            <Button disabled={!/^\d+$/.test(cashback) || referralPaisa === null} onClick={() => void send('/rewards/settings', 'PATCH', { cashbackPercent: Number(cashback), referralPaisa })}>{t('admin.ops.save')}</Button>
          </div>
        ) : null}
      </Panel>
      <Panel title={t('admin.ops.review')}>
        {reviews.length === 0 ? <p className="text-sm text-[#64748B]">{t('admin.ops.empty')}</p> : null}
        {reviews.map((review) => (
          <div key={review.id} className="mb-2 flex flex-wrap items-center gap-2 text-sm">
            <span>{review.kind} · {money(review.amount)} · {review.reason} · {review.status}</span>
            {canWrite && review.status === 'PENDING' ? (
              <>
                <Button onClick={() => void send(`/rewards/reviews/${review.id}`, 'POST', { decision: 'approve' })}>{t('admin.ops.approve')}</Button>
                <Button variant="outline" onClick={() => void send(`/rewards/reviews/${review.id}`, 'POST', { decision: 'reject' })}>{t('admin.ops.reject')}</Button>
              </>
            ) : null}
          </div>
        ))}
      </Panel>
    </Stack>
  );
}

function isSettings(value: unknown): value is Settings {
  return typeof value === 'object' && value !== null && 'cashbackPercent' in value && 'referralPaisa' in value;
}
