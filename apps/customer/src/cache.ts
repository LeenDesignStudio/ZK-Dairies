import type { TokenStore } from './session';

function cacheKey(key: string): string {
  return `zk.customer.cache.${key}`;
}

function isHttpError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number';
}

/** Keep the last successful read. A dropped network uses that copy. An HTTP error does not. */
export async function remember<T>(
  store: TokenStore,
  key: string,
  load: () => Promise<T>,
  now = new Date(),
): Promise<{ value: T; cached: boolean; at: string }> {
  try {
    const value = await load();
    await store.set(cacheKey(key), JSON.stringify({ at: now.toISOString(), value }));
    return { value, cached: false, at: now.toISOString() };
  } catch (error) {
    if (isHttpError(error)) {
      throw error;
    }
    const saved = await store.get(cacheKey(key));
    if (saved === null) {
      throw error;
    }
    try {
      const copy = JSON.parse(saved) as { at: string; value: T };
      return { value: copy.value, cached: true, at: copy.at };
    } catch {
      throw error;
    }
  }
}
