import { describe, expect, it } from 'vitest';
import { clearSession, readSession, saveSession, type TokenStore } from './session';

function memoryStore(): TokenStore & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    get: (key) => Promise.resolve(values.get(key) ?? null),
    set: (key, value) => {
      values.set(key, value);
      return Promise.resolve();
    },
    remove: (key) => {
      values.delete(key);
      return Promise.resolve();
    },
  };
}

describe('customer session store', () => {
  it('saves both tokens and clears them together', async () => {
    const store = memoryStore();
    expect(await readSession(store)).toBeNull();
    await saveSession(store, { accessToken: 'access', refreshToken: 'refresh' });
    expect(await readSession(store)).toEqual({ accessToken: 'access', refreshToken: 'refresh' });
    await clearSession(store);
    expect(await readSession(store)).toBeNull();
    expect(store.values.size).toBe(0);
  });
});
