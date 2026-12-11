import { describe, expect, it } from 'vitest';
import { remember } from './cache';
import type { TokenStore } from './session';

function memory(): TokenStore {
  const saved = new Map<string, string>();
  return {
    get: (key) => Promise.resolve(saved.get(key) ?? null),
    set: (key, value) => {
      saved.set(key, value);
      return Promise.resolve();
    },
    remove: (key) => {
      saved.delete(key);
      return Promise.resolve();
    },
  };
}

describe('offline cache', () => {
  it('uses the last read when the network drops and still throws an HTTP error', async () => {
    const store = memory();
    await expect(remember(store, 'home', async () => ({ balance: 100 }))).resolves.toEqual({
      value: { balance: 100 },
      cached: false,
    });
    await expect(
      remember(store, 'home', async () => Promise.reject(new Error('offline'))),
    ).resolves.toEqual({
      value: { balance: 100 },
      cached: true,
    });
    const http = Object.assign(new Error('Sign in required'), { status: 401 });
    await expect(remember(store, 'home', async () => Promise.reject(http))).rejects.toThrow(
      'Sign in required',
    );
  });
});
