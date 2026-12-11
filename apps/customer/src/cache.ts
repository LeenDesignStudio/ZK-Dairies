import type { TokenStore } from './session';

function cacheKey(key: string): string {
  return `zk.customer.cache.${key}`;
}

function isHttpError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'status' in error &&
    typeof error.status === 'number'
  );
}

/** Keep the last successful read. A dropped network uses that copy. An HTTP error does not. */
export async function remember<T>(
  store: TokenStore,
  key: string,
  load: () => Promise<T>,
): Promise<{ value: T; cached: boolean }> {
  try {
    const value = await load();
    await store.set(cacheKey(key), JSON.stringify(value));
    return { value, cached: false };
  } catch (error) {
    if (isHttpError(error)) {
      throw error;
    }
    const saved = await store.get(cacheKey(key));
    if (saved === null) {
      throw error;
    }
    try {
      return { value: JSON.parse(saved) as T, cached: true };
    } catch {
      throw error;
    }
  }
}
