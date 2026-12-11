import { ApiError, apiBase, refreshSession, request } from './api';
import { readSession, saveSession } from './session';
import { deviceStore } from './store';

export type Home = {
  name: string;
  phone: string;
  language: 'EN' | 'UR';
  balance: number;
  autoTopUp: boolean;
  autoTopUpAmount: number | null;
  pinSet: boolean;
  notify: { push: boolean; sms: boolean; whatsapp: boolean };
  today: { id: string; product: string; unit: string; slot: string; qty: number; status: string }[];
};

export type Product = { id: string; name: string; unit: string; price: number };
export type Address = {
  id: string;
  label: string;
  text: string;
  lat: string;
  lng: string;
  instructions: string;
  zone: string;
};
export type Plan = {
  id: string;
  product: string;
  unit: string;
  qty: number;
  slot: string;
  status: string;
  startDate: string;
  address: string;
};
export type Stop = {
  id: string;
  date: string;
  slot: string;
  qty: number;
  status: string;
  product: string;
};
export type StopDetail = Stop & {
  proof: { type: string; url: string | null } | null;
  rating: { stars: number; comment: string } | null;
  rider: {
    name: string;
    seenAt: string;
    lat: string;
    lng: string;
    etaSeconds: number | null;
  } | null;
};
export type Bill = {
  id: string;
  from: string;
  to: string;
  total: number;
  status: string;
  kind: string;
};
export type Chat = {
  tickets: { id: string; subject: string; status: string }[];
  messages: { id: string; direction: string; body: string; at: string }[];
};
export type Family = { id: string; name: string; phone: string };

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) {
    throw new ApiError('That did not work', 200);
  }
  return value as Record<string, unknown>;
}

function str(row: Record<string, unknown>, key: string): string {
  const value = row[key];
  return typeof value === 'string' ? value : '';
}

function int(row: Record<string, unknown>, key: string): number {
  const value = row[key];
  return typeof value === 'number' ? value : 0;
}

function list(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) {
    throw new ApiError('That did not work', 200);
  }
  return value.map((item) => record(item));
}

function bool(row: Record<string, unknown>, key: string, fallback: boolean): boolean {
  const value = row[key];
  return typeof value === 'boolean' ? value : fallback;
}

export async function loadHome(token: string): Promise<Home> {
  const row = record(await request('/me', { method: 'GET', token }));
  const notify = record(row.notify);
  const language = row.language === 'UR' ? 'UR' : 'EN';
  return {
    name: str(row, 'name'),
    phone: str(row, 'phone'),
    language,
    balance: int(row, 'balance'),
    autoTopUp: bool(row, 'autoTopUp', false),
    autoTopUpAmount: typeof row.autoTopUpAmount === 'number' ? row.autoTopUpAmount : null,
    pinSet: bool(row, 'pinSet', false),
    notify: {
      push: bool(notify, 'push', true),
      sms: bool(notify, 'sms', true),
      whatsapp: bool(notify, 'whatsapp', true),
    },
    today: list(row.today).map((item) => ({
      id: str(item, 'id'),
      product: str(item, 'product'),
      unit: str(item, 'unit'),
      slot: str(item, 'slot'),
      qty: int(item, 'qty'),
      status: str(item, 'status'),
    })),
  };
}

export async function loadProducts(): Promise<Product[]> {
  return list(await request('/catalog/products', { method: 'GET' })).map((item) => ({
    id: str(item, 'id'),
    name: str(item, 'name'),
    unit: str(item, 'unit'),
    price: int(item, 'price'),
  }));
}

export async function checkArea(
  lat: number,
  lng: number,
): Promise<{ name: string; slots: string[] }> {
  const row = record(await request('/catalog/check', { method: 'POST', body: { lat, lng } }));
  const slots = Array.isArray(row.slots)
    ? row.slots.filter((item): item is string => typeof item === 'string')
    : [];
  return { name: str(row, 'name'), slots };
}

export function onboard(body: {
  name: string;
  phone: string;
  address: string;
  lat: number;
  lng: number;
  productId: string;
  qty: number;
  slot: 'MORNING' | 'EVENING';
  startDate: string;
}): Promise<unknown> {
  return request('/auth/onboard', { method: 'POST', body });
}

export async function loadAddresses(token: string): Promise<Address[]> {
  return list(await request('/me/addresses', { method: 'GET', token })).map((item) => ({
    id: str(item, 'id'),
    label: str(item, 'label'),
    text: str(item, 'text'),
    lat: str(item, 'lat'),
    lng: str(item, 'lng'),
    instructions: str(item, 'instructions'),
    zone: str(item, 'zone'),
  }));
}

export function addAddress(
  token: string,
  body: { label: string; text: string; lat: number; lng: number; instructions?: string },
): Promise<unknown> {
  return request('/me/addresses', { method: 'POST', token, body });
}

export async function loadPlans(token: string): Promise<Plan[]> {
  return list(await request('/me/subscriptions', { method: 'GET', token })).map((item) => ({
    id: str(item, 'id'),
    product: str(item, 'product'),
    unit: str(item, 'unit'),
    qty: int(item, 'qty'),
    slot: str(item, 'slot'),
    status: str(item, 'status'),
    startDate: str(item, 'startDate'),
    address: str(item, 'address'),
  }));
}

export function addPlan(
  token: string,
  body: {
    addressId: string;
    productId: string;
    qty: number;
    slot: 'MORNING' | 'EVENING';
    startDate: string;
  },
): Promise<unknown> {
  return request('/me/subscriptions', { method: 'POST', token, body });
}

export function updatePlan(
  token: string,
  id: string,
  body: { qty: number; slot: 'MORNING' | 'EVENING' },
): Promise<unknown> {
  return request(`/me/subscriptions/${id}`, { method: 'PATCH', token, body });
}

export function pausePlan(token: string, id: string): Promise<unknown> {
  return request(`/me/subscriptions/${id}/pause`, { method: 'POST', token });
}

export function resumePlan(token: string, id: string): Promise<unknown> {
  return request(`/me/subscriptions/${id}/resume`, { method: 'POST', token });
}

export function skipPlan(token: string, id: string, date: string): Promise<unknown> {
  return request(`/me/subscriptions/${id}/skip`, { method: 'POST', token, body: { date } });
}

export function vacationPlan(
  token: string,
  id: string,
  from: string,
  to: string,
): Promise<unknown> {
  return request(`/me/subscriptions/${id}/vacation`, { method: 'POST', token, body: { from, to } });
}

export async function loadStops(token: string): Promise<Stop[]> {
  return list(await request('/me/deliveries', { method: 'GET', token })).map((item) => ({
    id: str(item, 'id'),
    date: str(item, 'date'),
    slot: str(item, 'slot'),
    qty: int(item, 'qty'),
    status: str(item, 'status'),
    product: str(item, 'product'),
  }));
}

export async function loadStop(token: string, id: string): Promise<StopDetail> {
  const row = record(await request(`/me/deliveries/${id}`, { method: 'GET', token }));
  const proof = row.proof === null ? null : record(row.proof);
  const rating = row.rating === null ? null : record(row.rating);
  const rider = row.rider === null ? null : record(row.rider);
  return {
    id: str(row, 'id'),
    date: str(row, 'date'),
    slot: str(row, 'slot'),
    qty: int(row, 'qty'),
    status: str(row, 'status'),
    product: str(row, 'product'),
    proof: proof
      ? { type: str(proof, 'type'), url: typeof proof.url === 'string' ? proof.url : null }
      : null,
    rating: rating ? { stars: int(rating, 'stars'), comment: str(rating, 'comment') } : null,
    rider: rider
      ? {
          name: str(rider, 'name'),
          seenAt: str(rider, 'seenAt'),
          lat: str(rider, 'lat'),
          lng: str(rider, 'lng'),
          etaSeconds: typeof rider.etaSeconds === 'number' ? rider.etaSeconds : null,
        }
      : null,
  };
}

export function rateStop(
  token: string,
  id: string,
  stars: number,
  comment: string,
): Promise<unknown> {
  return request(`/me/deliveries/${id}/rating`, {
    method: 'POST',
    token,
    body: { stars, comment },
  });
}

export async function placeOrder(
  token: string,
  body: {
    addressId: string;
    date: string;
    pin: string;
    lines: { productId: string; qty: number }[];
  },
): Promise<{ id: string; total: number; status: string }> {
  const row = record(await request('/me/orders', { method: 'POST', token, body }));
  return { id: str(row, 'id'), total: int(row, 'total'), status: str(row, 'status') };
}

export async function startTopUp(
  token: string,
  gateway: 'jazzcash' | 'easypaisa' | 'card',
  amount: number,
  pin: string,
  code?: string,
): Promise<string> {
  const body = code ? { gateway, amount, pin, code } : { gateway, amount, pin };
  const row = record(await request('/me/wallet/topups', { method: 'POST', token, body }));
  const url = str(row, 'url');
  if (url.length === 0) {
    throw new ApiError('That did not work', 200);
  }
  return url;
}

export function startBank(
  token: string,
  amount: number,
  pin: string,
  proofBase64: string,
  contentType: string,
  code?: string,
): Promise<unknown> {
  const body = code
    ? { amount, pin, proofBase64, contentType, code }
    : { amount, pin, proofBase64, contentType };
  return request('/me/wallet/topups/bank', { method: 'POST', token, body });
}

export type LedgerRow = { at: string; type: string; amount: number };

/** The statement is CSV: date,type,amount (paisa, signed). */
export function parseStatement(csv: string): LedgerRow[] {
  return csv
    .split('\n')
    .slice(1)
    .map((line) => line.split(','))
    .filter((cells) => cells.length >= 3)
    .map(([at, type, amount]) => ({ at: at ?? '', type: type ?? '', amount: Number(amount) || 0 }));
}

export function setAutoTopUp(
  token: string,
  autoTopUp: boolean,
  autoTopUpAmount: number | null,
): Promise<unknown> {
  return request('/me/wallet', { method: 'PATCH', token, body: { autoTopUp, autoTopUpAmount } });
}

export async function statementText(token: string): Promise<string> {
  const response = await fetch(`${apiBase()}/me/wallet/statement`, {
    headers: { authorization: `Bearer ${token}` },
  });
  const text = await response.text();
  if (!response.ok) {
    throw new ApiError(text.length > 0 ? text : 'That did not work', response.status);
  }
  return text;
}

export async function loadBills(token: string): Promise<Bill[]> {
  return list(await request('/me/invoices', { method: 'GET', token })).map((item) => ({
    id: str(item, 'id'),
    from: str(item, 'from'),
    to: str(item, 'to'),
    total: int(item, 'total'),
    status: str(item, 'status'),
    kind: str(item, 'kind'),
  }));
}

export async function loadChat(token: string): Promise<Chat> {
  const row = record(await request('/me/support', { method: 'GET', token }));
  return {
    tickets: list(row.tickets).map((item) => ({
      id: str(item, 'id'),
      subject: str(item, 'subject'),
      status: str(item, 'status'),
    })),
    messages: list(row.messages).map((item) => ({
      id: str(item, 'id'),
      direction: str(item, 'direction'),
      body: str(item, 'body'),
      at: str(item, 'at'),
    })),
  };
}

export function sendChat(token: string, body: string): Promise<unknown> {
  return request('/me/support', { method: 'POST', token, body: { body } });
}

export async function loadFamily(token: string): Promise<Family[]> {
  return list(await request('/me/family', { method: 'GET', token })).map((item) => ({
    id: str(item, 'id'),
    name: str(item, 'name'),
    phone: str(item, 'phone'),
  }));
}

export function addFamily(token: string, name: string, phone: string): Promise<unknown> {
  return request('/me/family', { method: 'POST', token, body: { name, phone } });
}

export function removeFamily(token: string, id: string): Promise<unknown> {
  return request(`/me/family/${id}`, { method: 'DELETE', token });
}

export function setPin(token: string, pin: string, current?: string): Promise<unknown> {
  return request('/me/pin', { method: 'POST', token, body: current ? { pin, current } : { pin } });
}

export function setNotify(
  token: string,
  notify: { push: boolean; sms: boolean; whatsapp: boolean },
): Promise<unknown> {
  return request('/me/notify', { method: 'PATCH', token, body: notify });
}

export function setLanguage(token: string, language: 'EN' | 'UR'): Promise<unknown> {
  return request('/me', { method: 'PATCH', token, body: { language } });
}

export function authed<T>(load: (token: string) => Promise<T>): Promise<T> {
  return readSession(deviceStore()).then(async (session) => {
    if (!session) {
      throw new ApiError('Sign in required', 401);
    }
    try {
      return await load(session.accessToken);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) {
        throw error;
      }
      const next = await refreshSession(session.refreshToken);
      await saveSession(deviceStore(), next);
      return load(next.accessToken);
    }
  });
}

export function qtyOf(text: string): number | null {
  if (!/^\d+$/.test(text.trim())) {
    return null;
  }
  const qty = Number(text.trim());
  if (!Number.isInteger(qty) || qty < 1 || qty > 20) {
    return null;
  }
  return qty;
}

/** Whole rupees, optional two decimals, as integer paisa. */
export function rupeesToPaisa(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }
  const parts = trimmed.split('.');
  const whole = parts[0] ?? '0';
  const fraction = parts[1] ?? '';
  const paisa = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(paisa) || paisa < 1 || paisa > 100_000_000) {
    return null;
  }
  return paisa;
}
