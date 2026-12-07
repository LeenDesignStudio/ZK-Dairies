export const ACCESS_KEY = 'zk.rider.access';
export const REFRESH_KEY = 'zk.rider.refresh';
export const DEVICE_KEY = 'zk.rider.device';

export type TokenStore = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
};

export type StoredSession = { accessToken: string; refreshToken: string };

export async function saveSession(store: TokenStore, session: StoredSession): Promise<void> {
  await store.set(ACCESS_KEY, session.accessToken);
  await store.set(REFRESH_KEY, session.refreshToken);
}

export async function readSession(store: TokenStore): Promise<StoredSession | null> {
  const accessToken = await store.get(ACCESS_KEY);
  const refreshToken = await store.get(REFRESH_KEY);
  if (!accessToken || !refreshToken) {
    return null;
  }
  return { accessToken, refreshToken };
}

export async function clearSession(store: TokenStore): Promise<void> {
  await store.remove(ACCESS_KEY);
  await store.remove(REFRESH_KEY);
}

export async function deviceId(store: TokenStore): Promise<string> {
  const saved = await store.get(DEVICE_KEY);
  if (saved && saved.length >= 8) {
    return saved;
  }
  const next = `rider-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  await store.set(DEVICE_KEY, next);
  return next;
}
