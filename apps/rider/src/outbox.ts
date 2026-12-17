import { Platform } from 'react-native';
import { expired, type ItemState, type Meta, type OutboxItem } from './queue';
import { deviceStore } from './store';

const WEB_KEY = 'zk.rider.outbox';

type Row = { id: string; path: string; body: string; at: string; meta: string; state: string; note: string };

type Sqlite = {
  execSync(sql: string): void;
  runSync(sql: string, params: (string | number)[]): void;
  getAllSync(sql: string): Row[];
  getFirstSync(sql: string, params: string[]): { value: string } | null;
};

let database: Sqlite | null | undefined;
let memory: OutboxItem[] | undefined;
let sequence = 0;

async function open(): Promise<Sqlite | null> {
  if (database !== undefined) {
    return database;
  }
  if (Platform.OS === 'web') {
    database = null;
    return null;
  }
  try {
    const sqlite = await import('expo-sqlite');
    const opened: Sqlite = sqlite.openDatabaseSync('zk-rider');
    opened.execSync(
      `CREATE TABLE IF NOT EXISTS actions (id TEXT PRIMARY KEY, path TEXT NOT NULL, body TEXT NOT NULL, at TEXT NOT NULL, meta TEXT NOT NULL, state TEXT NOT NULL, note TEXT NOT NULL);
       CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, value TEXT NOT NULL);
       CREATE TABLE IF NOT EXISTS outbox (id TEXT PRIMARY KEY, path TEXT NOT NULL, body TEXT NOT NULL);
       INSERT OR IGNORE INTO actions SELECT id, path, body, strftime('%Y-%m-%dT%H:%M:%fZ','now'), '{"action":"REPORT"}', 'WAITING', '' FROM outbox;
       DELETE FROM outbox;`,
    );
    database = opened;
  } catch {
    database = null;
  }
  return database;
}

/** Browsers keep the list in local storage. A list too big for it lives until the tab closes. */
async function webItems(): Promise<OutboxItem[]> {
  if (memory) {
    return memory;
  }
  const saved = await deviceStore().get(WEB_KEY).catch(() => null);
  try {
    const parsed: unknown = JSON.parse(saved ?? '[]');
    memory = Array.isArray(parsed) ? (parsed as OutboxItem[]) : [];
  } catch {
    memory = [];
  }
  return memory;
}

async function saveWeb(items: OutboxItem[]): Promise<void> {
  memory = items;
  try {
    await deviceStore().set(WEB_KEY, JSON.stringify(items));
  } catch {
    // Local storage is full. The copy in memory is still sent.
  }
}

export async function listItems(): Promise<OutboxItem[]> {
  const sqlite = await open();
  if (!sqlite) {
    return [...(await webItems())];
  }
  return sqlite.getAllSync('SELECT * FROM actions ORDER BY rowid').map((row) => ({
    ...row,
    meta: JSON.parse(row.meta) as Meta,
    state: row.state as ItemState,
  }));
}

export async function addItem(input: { path: string; body: unknown; meta: Meta; state: ItemState; at: string }): Promise<void> {
  sequence += 1;
  const item: OutboxItem = {
    id: `${Date.now()}-${sequence}`,
    path: input.path,
    // A sent action is kept for the list only, without its photo.
    body: input.state === 'WAITING' ? JSON.stringify(input.body) : '',
    at: input.at,
    meta: input.meta,
    state: input.state,
    note: '',
  };
  const sqlite = await open();
  if (sqlite) {
    sqlite.runSync('INSERT INTO actions (id, path, body, at, meta, state, note) VALUES (?, ?, ?, ?, ?, ?, ?)', [
      item.id,
      item.path,
      item.body,
      item.at,
      JSON.stringify(item.meta),
      item.state,
      item.note,
    ]);
  } else {
    await saveWeb([...(await webItems()), item]);
  }
  await removeItems(expired(await listItems()));
}

export async function settleItem(id: string, state: ItemState, note: string): Promise<void> {
  const sqlite = await open();
  if (sqlite) {
    sqlite.runSync("UPDATE actions SET state = ?, note = ?, body = '' WHERE id = ?", [state, note, id]);
    return;
  }
  await saveWeb((await webItems()).map((item) => (item.id === id ? { ...item, state, note, body: '' } : item)));
}

export async function removeItems(ids: readonly string[]): Promise<void> {
  if (ids.length === 0) {
    return;
  }
  const sqlite = await open();
  if (!sqlite) {
    await saveWeb((await webItems()).filter((item) => !ids.includes(item.id)));
    return;
  }
  for (const id of ids) {
    sqlite.runSync('DELETE FROM actions WHERE id = ?', [id]);
  }
}

/** The last copy of the day, for when there is no connection. */
export async function readCache(key: string): Promise<string | null> {
  const sqlite = await open();
  return sqlite ? (sqlite.getFirstSync('SELECT value FROM cache WHERE key = ?', [key])?.value ?? null) : deviceStore().get(key);
}

export async function writeCache(key: string, value: string): Promise<void> {
  const sqlite = await open();
  if (sqlite) {
    sqlite.runSync('INSERT OR REPLACE INTO cache (key, value) VALUES (?, ?)', [key, value]);
    return;
  }
  await deviceStore()
    .set(key, value)
    .catch(() => undefined);
}
