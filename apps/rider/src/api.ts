import Constants from 'expo-constants';
import { flush, type OutboxItem } from './queue';
import { readSession, saveSession, type TokenStore } from './session';
import { deviceStore } from './store';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

type Sqlite = {
  execSync(sql: string): void;
  runSync(sql: string, params: (string | number)[]): void;
  getAllSync(sql: string): OutboxItem[];
};

let database: Sqlite | null | undefined;

async function db(): Promise<Sqlite | null> {
  if (database !== undefined) {
    return database;
  }
  try {
    const sqlite = await import('expo-sqlite');
    const opened = sqlite.openDatabaseSync('zk-rider');
    opened.execSync(
      'CREATE TABLE IF NOT EXISTS outbox (id TEXT PRIMARY KEY, path TEXT NOT NULL, body TEXT NOT NULL)',
    );
    database = opened;
  } catch {
    database = null;
  }
  return database;
}

const memory: OutboxItem[] = [];
let sequence = 0;

export async function enqueue(path: string, body: unknown): Promise<void> {
  sequence += 1;
  const item = { id: `${Date.now()}-${sequence}`, path, body: JSON.stringify(body) };
  const sqlite = await db();
  if (!sqlite) {
    memory.push(item);
    return;
  }
  sqlite.runSync('INSERT INTO outbox (id, path, body) VALUES (?, ?, ?)', [
    item.id,
    item.path,
    item.body,
  ]);
}

async function pending(): Promise<OutboxItem[]> {
  const sqlite = await db();
  if (!sqlite) {
    return [...memory];
  }
  return sqlite.getAllSync('SELECT id, path, body FROM outbox ORDER BY rowid');
}

async function removeItem(id: string): Promise<void> {
  const sqlite = await db();
  if (!sqlite) {
    const index = memory.findIndex((item) => item.id === id);
    if (index >= 0) {
      memory.splice(index, 1);
    }
    return;
  }
  sqlite.runSync('DELETE FROM outbox WHERE id = ?', [id]);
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
  const headers: Record<string, string> = {};
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
  }
  if (token) {
    headers.authorization = `Bearer ${token}`;
  }
  let response: Response;
  try {
    response = await fetch(`${apiBase()}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (method === 'POST' && body !== undefined && path.startsWith('/run/')) {
      await enqueue(path, body);
    }
    throw error;
  }
  const text = await response.text();
  let payload: unknown = null;
  if (text.length > 0) {
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      payload = null;
    }
  }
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

export async function syncOutbox(store: TokenStore): Promise<void> {
  const session = await readSession(store);
  if (!session) {
    return;
  }
  let access = session.accessToken;
  await flush(
    await pending(),
    async (item) => {
      const post = async (token: string): Promise<number | null> => {
        try {
          const response = await fetch(`${apiBase()}${item.path}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
            body: item.body,
          });
          return response.status;
        } catch {
          return null;
        }
      };
      const status = await post(access);
      if (status !== 401) {
        return status;
      }
      const next = await refreshSession(store);
      if (!next) {
        return 401;
      }
      access = next;
      return post(next);
    },
    async (id) => {
      await removeItem(id);
    },
  );
}

export async function refreshSession(store: TokenStore): Promise<string | null> {
  const session = await readSession(store);
  if (!session) {
    return null;
  }
  try {
    const payload = await request('/auth/rider/refresh', 'POST', undefined, {
      refreshToken: session.refreshToken,
    });
    if (!isSession(payload)) {
      return null;
    }
    await saveSession(store, {
      accessToken: payload.accessToken,
      refreshToken: payload.refreshToken,
    });
    return payload.accessToken;
  } catch {
    return null;
  }
}

function isSession(value: unknown): value is { accessToken: string; refreshToken: string } {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const row = value as Record<string, unknown>;
  return typeof row.accessToken === 'string' && typeof row.refreshToken === 'string';
}

function messageOf(body: unknown): string {
  if (typeof body !== 'object' || body === null || !('message' in body)) {
    return 'That did not work';
  }
  const message = body.message;
  return typeof message === 'string' && message.length > 0 ? message : 'That did not work';
}

/** How many offline changes are still waiting to be sent. */
export async function pendingCount(): Promise<number> {
  return (await pending()).length;
}
