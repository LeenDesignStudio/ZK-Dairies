import Constants from 'expo-constants';
import { addItem, listItems, removeItems, settleItem } from './outbox';
import { flush, queueDecision, type Meta, type SendResult } from './queue';
import { deviceId, readSession, saveSession, type TokenStore } from './session';
import { deviceStore } from './store';

const TIMEOUT_MS = 20_000;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export function apiBase(): string {
  const extra = Constants.expoConfig?.extra;
  const url = extra && typeof extra === 'object' && 'apiUrl' in extra ? extra.apiUrl : undefined;
  return typeof url === 'string' && url.length > 0 ? url : 'http://localhost:3001';
}

export async function request(
  path: string,
  method: 'GET' | 'POST',
  token: string | undefined,
  body?: unknown,
  retried = false,
): Promise<unknown> {
  const response = await call(path, method, token, body === undefined ? undefined : JSON.stringify(body));
  const payload = await payloadOf(response);
  if (response.status === 401 && token && !retried && path !== '/auth/rider/refresh') {
    const next = await refreshSession(deviceStore());
    if (next) {
      return request(path, method, next, body, true);
    }
  }
  if (!response.ok) {
    throw new ApiError(messageOf(payload), response.status);
  }
  return payload;
}

async function call(path: string, method: 'GET' | 'POST', token: string | undefined, body: string | undefined): Promise<Response> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    return await fetch(`${apiBase()}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body,
      signal: abort.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function payloadOf(response: Response): Promise<unknown> {
  const text = await response.text();
  try {
    return text.length > 0 ? (JSON.parse(text) as unknown) : null;
  } catch {
    return null;
  }
}

/** Read with the saved session. */
export async function read(path: string): Promise<unknown> {
  const session = await readSession(deviceStore());
  if (!session) {
    throw new ApiError('Sign in required', 401);
  }
  return request(path, 'GET', session.accessToken);
}

/** Send now or not at all. For things that are no use later, such as a customer code or a call. */
export async function send(path: string, body: unknown): Promise<unknown> {
  const session = await readSession(deviceStore());
  if (!session) {
    throw new ApiError('Sign in required', 401);
  }
  return request(path, 'POST', session.accessToken, body);
}

export type WriteResult = { queued: true } | { queued: false; value: unknown };

let turn: Promise<unknown> = Promise.resolve();

/** One at a time, so a saved action is never overtaken by a newer one. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const next = turn.then(work, work);
  turn = next.catch(() => undefined);
  return next;
}

/**
 * Send an action, or keep it on the phone when there is no connection.
 * A refusal from the server is thrown, because waiting would not change it.
 */
export function write(path: string, body: Record<string, unknown>, meta: Meta): Promise<WriteResult> {
  return inTurn(async () => {
    const at = new Date().toISOString();
    const keep = async (): Promise<WriteResult> => {
      await addItem({ path, body, meta, state: 'WAITING', at });
      return { queued: true };
    };
    if (!(await flushWaiting())) {
      return keep();
    }
    try {
      const value = await send(path, body);
      await addItem({ path, body, meta, state: 'SENT', at });
      return { queued: false, value };
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      return keep();
    }
  });
}

/** A position is only useful while it is fresh, so one waiting position replaces the last. */
export function writePoint(point: { lat: number; lng: number }): Promise<void> {
  return inTurn(async () => {
    const at = new Date().toISOString();
    const body = { ...point, at };
    try {
      await send('/run/location', body);
    } catch (error) {
      if (error instanceof ApiError) {
        return;
      }
      const old = (await listItems()).filter((item) => item.state === 'WAITING' && item.meta.action === 'LOCATION');
      await removeItems(old.map((item) => item.id));
      await addItem({ path: '/run/location', body, meta: { action: 'LOCATION' }, state: 'WAITING', at });
    }
  });
}

/** Send everything that is waiting. False when something is still waiting. */
export function syncOutbox(): Promise<boolean> {
  return inTurn(flushWaiting);
}

async function flushWaiting(): Promise<boolean> {
  const waiting = (await listItems()).filter((item) => item.state === 'WAITING');
  if (waiting.length === 0) {
    return true;
  }
  const store = deviceStore();
  return flush(
    waiting,
    async (item) => {
      const session = await readSession(store);
      if (!session) {
        return { status: 401, message: '' };
      }
      const first = await post(item.path, item.body, session.accessToken);
      if (first.status !== 401) {
        return first;
      }
      const next = await refreshSession(store);
      return next ? post(item.path, item.body, next) : first;
    },
    (item, state, note) => settleItem(item.id, state, note),
  );
}

async function post(path: string, body: string, token: string): Promise<SendResult> {
  try {
    const response = await call(path, 'POST', token, body);
    const refused = queueDecision(response.status) === 'rejected';
    return { status: response.status, message: refused ? messageOf(await payloadOf(response)) : '' };
  } catch {
    return { status: null, message: '' };
  }
}

let refreshing: Promise<string | null> | null = null;

/** Two requests can expire together. They share one refresh, because a used token signs the rider out. */
export function refreshSession(store: TokenStore): Promise<string | null> {
  refreshing ??= renew(store).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function renew(store: TokenStore): Promise<string | null> {
  const session = await readSession(store);
  if (!session) {
    return null;
  }
  try {
    const payload = await request('/auth/rider/refresh', 'POST', undefined, {
      refreshToken: session.refreshToken,
      deviceId: await deviceId(store),
    });
    if (!isSession(payload)) {
      return null;
    }
    await saveSession(store, { accessToken: payload.accessToken, refreshToken: payload.refreshToken });
    return payload.accessToken;
  } catch {
    return null;
  }
}

export function isSession(value: unknown): value is { accessToken: string; refreshToken: string } {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const row = value as Record<string, unknown>;
  return typeof row.accessToken === 'string' && typeof row.refreshToken === 'string';
}

function messageOf(body: unknown): string {
  if (typeof body !== 'object' || body === null || !('message' in body)) {
    return '';
  }
  return typeof body.message === 'string' ? body.message : '';
}
