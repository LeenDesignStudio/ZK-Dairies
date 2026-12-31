import { ApiError, refreshSession, request, type SessionTokens } from './api';
import { readSession, saveSession } from './session';
import { deviceStore } from './store';

export type Slot = 'MORNING' | 'EVENING';
export type Gateway = 'jazzcash' | 'easypaisa' | 'card';
export type Language = 'EN' | 'UR';

export type HomeStop = { id: string; subscriptionId: string; product: string; unit: string; slot: string; qty: number; status: string; address: string };
export type Home = {
  name: string;
  phone: string;
  language: Language;
  balance: number;
  autoTopUp: boolean;
  autoTopUpAmount: number | null;
  pinSet: boolean;
  unread: number;
  cutoff: { time: string; from: string };
  today: HomeStop[];
  tomorrow: HomeStop[];
};
export type Product = { id: string; name: string; unit: string; price: number; addon: boolean; category: string; imageUrl: string | null };
export type Address = { id: string; label: string; text: string; lat: string; lng: string; instructions: string; zone: string; slots: string[]; isDefault: boolean; plans: number; paused: boolean };
export type Plan = {
  id: string;
  productId: string;
  product: string;
  unit: string;
  price: number;
  qty: number;
  slot: string;
  days: number[];
  status: string;
  onHold: boolean;
  startDate: string;
  addressId: string;
  address: string;
  zone: string;
  slots: string[];
  pause: { from: string; to: string; openEnded: boolean; kind: string } | null;
};
export type Stop = { id: string; subscriptionId: string; date: string; slot: string; qty: number; status: string; product: string; unit: string; price: number };
export type StopDetail = {
  id: string;
  date: string;
  slot: string;
  qty: number;
  status: string;
  product: string;
  unit: string;
  riderName: string | null;
  deliveredAt: string | null;
  proof: { type: string; url: string | null } | null;
  rating: { stars: number; comment: string; tags: string[] } | null;
  rider: { name: string; seenAt: string; lat: string; lng: string; etaSeconds: number | null } | null;
  home: { lat: string; lng: string } | null;
  stopsAway: number | null;
  loadedAt: string | null;
};
export type Order = {
  id: string;
  number: number;
  date: string;
  total: number;
  /** Taken off the items, for example a referral discount. total is what was charged. */
  discount: number;
  status: string;
  canCancel: boolean;
  cutoff: string;
  address: string;
  lines: { productId: string; product: string; unit: string; qty: number; amount: number }[];
};
export type Wallet = {
  balance: number;
  minBalance: number;
  creditLimit: number;
  alertBelow: number;
  onHold: boolean;
  daysLeft: number | null;
  autoTopUp: boolean;
  autoTopUpAmount: number | null;
  autoTopUpBelow: number | null;
  autoTopUpMethod: string | null;
  rewards: number;
  friends: number;
  deposit: number;
  bank: { title: string; name: string; iban: string } | null;
};
export type Movement = { id: string; type: string; amount: number; at: string; detail: string; qty: number | null; topUpId: string | null };
export type TopUp = { id: string; status: string; amount: number; gateway: string; reference: string; at: string; promo: { code: string; credit: number } | null; balanceAfter: number | null };
export type Statement = { month: string; from: string; to: string; current: boolean; deliveries: number; charged: number };
export type Bill = { id: string; number: number; from: string; to: string; total: number; status: string; kind: string };
export type Referral = { code: string; reward: number; joined: number; pending: number; earned: number };
export type Promo = { code: string; kind: string; amount: number; maxCredit: number | null; minTopUp: number };
export type Note = { id: string; event: string; title: string; body: string; at: string; read: boolean };
export type Profile = { name: string; phone: string; email: string; language: Language; photoUrl: string | null };
export type Channels = { push: boolean; sms: boolean; whatsapp: boolean };
export type Topic = 'DELIVERY' | 'WALLET' | 'LOW_BALANCE' | 'BILLS' | 'OFFERS';
export type Family = { id: string; name: string; phone: string; relation: string; notify: boolean; canReceive: boolean };
export type Ticket = { id: string; number: number; subject: string; status: string; category: string; at: string; updatedAt: string; lastBy: string | null };
export type Thread = Ticket & { messages: { id: string; mine: boolean; author: string | null; body: string; at: string }[] };
export type Contact = { phone: string | null; whatsapp: string | null; privacyUrl: string | null; termsUrl: string | null };
export type Area = { id: string; name: string; slots: string[] };

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

/** Our own API, so the answer is trusted once it has a body of the right kind. */
function body<T>(value: unknown): T {
  if (typeof value !== 'object' || value === null) {
    throw new ApiError('That did not work', 200);
  }
  return value as T;
}

let refreshing: Promise<SessionTokens> | null = null;

/** A refresh token works once, so requests that expire together share one refresh. */
function renew(refreshToken: string): Promise<SessionTokens> {
  refreshing ??= refreshSession(refreshToken)
    .then(async (next) => {
      await saveSession(deviceStore(), next);
      return next;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export async function authed<T>(load: (token: string) => Promise<T>): Promise<T> {
  const session = await readSession(deviceStore());
  if (!session) {
    throw new ApiError('Sign in required', 401);
  }
  try {
    return await load(session.accessToken);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) {
      throw error;
    }
    // Another request may have renewed the session while this one was failing.
    const latest = await readSession(deviceStore());
    if (latest && latest.accessToken !== session.accessToken) {
      return load(latest.accessToken);
    }
    return load((await renew(session.refreshToken)).accessToken);
  }
}

function call<T>(method: Method, path: string, input?: unknown): Promise<T> {
  return authed(async (token) => body<T>(await request(path, { method, token, body: input })));
}

async function open<T>(method: Method, path: string, input?: unknown): Promise<T> {
  return body<T>(await request(path, { method, body: input }));
}

// Open to everyone
export type PlaceHit = { id: string; title: string; detail: string };
export type PlaceSpot = { lat: number; lng: number; address: string };
export const searchPlaces = (text: string, session: string, near: { lat: number; lng: number }) =>
  open<PlaceHit[]>('GET', `/places/search?${new URLSearchParams({ q: text, session, lat: near.lat.toFixed(5), lng: near.lng.toFixed(5) }).toString()}`);
export const placeSpot = (id: string, session: string) => open<PlaceSpot>('GET', `/places/spot?${new URLSearchParams({ id, session }).toString()}`);
export const loadProducts = () => open<Product[]>('GET', '/catalog/products');
export const checkArea = (lat: number, lng: number) => open<Area>('POST', '/catalog/check', { lat, lng });
export const loadContact = () => open<Contact>('GET', '/catalog/contact');

// Account
export const loadHome = () => call<Home>('GET', '/me');
export const loadProfile = () => call<Profile>('GET', '/me/profile');
export const saveProfile = (input: Partial<{ name: string; email: string; language: Language }>) => call<unknown>('PATCH', '/me', input);
export const savePhoto = (base64: string, contentType: string) => call<{ photoUrl: string }>('POST', '/me/photo', { base64, contentType });
export const setPin = (pin: string, current?: string) => call<unknown>('POST', '/me/pin', current ? { pin, current } : { pin });
export const loadTopics = () => call<Record<Topic, Channels>>('GET', '/me/notify');
export const saveTopic = (topic: Topic, channels: Channels) => call<Record<Topic, Channels>>('PATCH', '/me/notify', { topic, channels });
export const loadNotes = () => call<Note[]>('GET', '/me/notifications');
export const readNotes = (id?: string) => call<unknown>('POST', '/me/notifications/read', id ? { id } : {});
export const registerDevice = (input: { token: string; platform: 'ios' | 'android'; deviceId?: string }) => call<unknown>('POST', '/me/devices', input);
export const forgetDevice = (token: string) => call<unknown>('POST', '/me/devices/forget', { token });
export const askDeletion = () => call<unknown>('POST', '/auth/customer/deletion');
export const askExport = () => call<unknown>('POST', '/auth/customer/export');

// Addresses and family
export type AddressInput = { label: string; text: string; lat: number; lng: number; instructions?: string };
export const loadAddresses = () => call<Address[]>('GET', '/me/addresses');
export const addAddress = (input: AddressInput) => call<{ id: string }>('POST', '/me/addresses', input);
export const saveAddress = (id: string, input: Partial<AddressInput> & { isDefault?: true }) => call<unknown>('PATCH', `/me/addresses/${id}`, input);
export const removeAddress = (id: string) => call<unknown>('DELETE', `/me/addresses/${id}`);
export type LeadInput = { text: string; area: string; lat: number; lng: number; qty?: number; slot?: Slot };
export const saveLead = (input: LeadInput) => call<unknown>('POST', '/me/lead', input);
export type FamilyInput = { name: string; relation?: string; notify: boolean; canReceive: boolean };
export const loadFamily = () => call<Family[]>('GET', '/me/family');
export const addFamily = (input: FamilyInput & { phone: string }) => call<unknown>('POST', '/me/family', input);
export const saveFamily = (id: string, input: FamilyInput) => call<unknown>('PATCH', `/me/family/${id}`, input);
export const removeFamily = (id: string) => call<unknown>('DELETE', `/me/family/${id}`);

// Plans and deliveries
export const loadPlans = () => call<Plan[]>('GET', '/me/subscriptions');
export const addPlan = (input: { addressId: string; productId: string; qty: number; slot: Slot; days: number[]; startDate: string }) => call<{ id: string }>('POST', '/me/subscriptions', input);
export const savePlan = (id: string, input: { qty: number; slot: Slot; days?: number[] }) => call<{ from: string }>('PATCH', `/me/subscriptions/${id}`, input);
export const pausePlan = (id: string, from?: string) => call<{ from: string }>('POST', `/me/subscriptions/${id}/pause`, from ? { from } : {});
export const resumePlan = (id: string) => call<{ from: string }>('POST', `/me/subscriptions/${id}/resume`);
export const skipPlan = (id: string, date: string) => call<unknown>('POST', `/me/subscriptions/${id}/skip`, { date });
export const cancelPlan = (id: string, reason?: string) => call<unknown>('POST', `/me/subscriptions/${id}/cancel`, reason ? { reason } : {});
export const startVacation = (input: { from: string; to: string; planIds: string[]; remind: boolean }) => call<unknown>('POST', '/me/vacation', input);
export const loadStops = (from: string, to: string) => call<Stop[]>('GET', `/me/deliveries?from=${from}&to=${to}`);
export const loadStop = (id: string) => call<StopDetail>('GET', `/me/deliveries/${id}`);
/** A masked number for today's rider. */
export const callRider = (id: string) => call<{ number: string }>('POST', `/me/deliveries/${id}/call`);
export const rateStop = (id: string, input: { stars: number; comment?: string; tags: string[] }) => call<unknown>('POST', `/me/deliveries/${id}/rating`, input);

// Orders and money
export const loadOrders = () => call<Order[]>('GET', '/me/orders');
export const placeOrder = (input: { addressId: string; date: string; pin: string; lines: { productId: string; qty: number }[] }) => call<{ id: string }>('POST', '/me/orders', input);
export const cancelOrder = (id: string) => call<unknown>('POST', `/me/orders/${id}/cancel`);
export const loadWallet = () => call<Wallet>('GET', '/me/wallet');
export const loadMovements = (kind: 'all' | 'credit' | 'debit', before?: string) =>
  call<{ items: Movement[]; next: string | null }>('GET', `/me/wallet/transactions?kind=${kind}${before ? `&before=${encodeURIComponent(before)}` : ''}`);
export const startTopUp = (input: { gateway: Gateway; amount: number; pin: string; code?: string }) => call<{ id: string; url: string }>('POST', '/me/wallet/topups', input);
export const startBank = (input: { amount: number; pin: string; proofBase64: string; contentType: string; reference?: string; code?: string }) => call<{ id: string }>('POST', '/me/wallet/topups/bank', input);
export const loadTopUp = (id: string) => call<TopUp>('GET', `/me/wallet/topups/${id}`);
export const saveAutoTopUp = (input: { autoTopUp: boolean; autoTopUpAmount?: number; autoTopUpBelow?: number; autoTopUpMethod?: string }) => call<unknown>('PATCH', '/me/wallet', input);
export const loadStatements = () => call<Statement[]>('GET', '/me/statements');
export const loadBills = () => call<Bill[]>('GET', '/me/invoices');
export const fileLink = (kind: 'invoice' | 'statement' | 'receipt', id: string) => call<{ path: string }>('POST', '/me/links', { kind, id });
export const loadReferral = () => call<Referral>('GET', '/me/referral');
export const claimReferral = (code: string) => call<unknown>('POST', '/wallet/referral/claim', { code });
export type ReferralScope = 'ANY' | 'ORDER' | 'DELIVERY';
export type SignupReferral = {
  active: boolean;
  code: string;
  referrerAmount: number;
  friendMax: number;
  friendScope: ReferralScope;
  referrerScope: ReferralScope;
  rates: { productId: string; product: string; unit: string; perUnit: number }[];
  joined: number;
  ordered: number;
  saved: number;
  waiting: number;
  welcome: { status: 'WAITING' | 'USED'; amount: number | null } | null;
};
export const loadSignupReferral = () => call<SignupReferral>('GET', '/me/signup-referral');
export const checkPromo = (code: string, amount: number) => call<Promo>('POST', '/me/promo', { code, amount });

// Support
export const loadTickets = () => call<Ticket[]>('GET', '/me/support');
export const loadThread = (id: string) => call<Thread>('GET', `/me/support/${id}`);
export const openTicket = (input: { body: string; category: string; deliveryId?: string }) => call<{ id: string; number: number }>('POST', '/me/support', input);
export const replyTicket = (id: string, text: string) => call<unknown>('POST', `/me/support/${id}`, { body: text });

// Joining
export type JoinInput = AddressInput & { signUpToken: string; name: string; email?: string; language: Language; referralCode?: string };
export const join = (input: JoinInput) => open<SessionTokens>('POST', '/auth/onboard', input);
export const checkReferralCode = (signUpToken: string, code: string) => open<{ valid: true }>('POST', '/auth/referral-check', { signUpToken, code });
export const saveNewLead = (input: LeadInput & { signUpToken: string; name: string }) => open<unknown>('POST', '/auth/lead', input);

/** Whole rupees, optional two decimals, as integer paisa. */
export function rupeesToPaisa(text: string): number | null {
  const trimmed = text.trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }
  const parts = trimmed.split('.');
  const paisa = Number(parts[0] ?? '0') * 100 + Number((parts[1] ?? '').padEnd(2, '0'));
  if (!Number.isSafeInteger(paisa) || paisa < 1 || paisa > 100_000_000) {
    return null;
  }
  return paisa;
}
