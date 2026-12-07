import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { TokenStore } from './session';

type WebStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

function webStorage(): WebStorage {
  const storage = (globalThis as { localStorage?: WebStorage }).localStorage;
  if (storage) {
    return storage;
  }
  const memory = new Map<string, string>();
  return {
    getItem: (key) => memory.get(key) ?? null,
    setItem: (key, value) => {
      memory.set(key, value);
    },
    removeItem: (key) => {
      memory.delete(key);
    },
  };
}

export function deviceStore(): TokenStore {
  if (Platform.OS === 'web') {
    const storage = webStorage();
    return {
      get: (key) => Promise.resolve(storage.getItem(key)),
      set: (key, value) => {
        storage.setItem(key, value);
        return Promise.resolve();
      },
      remove: (key) => {
        storage.removeItem(key);
        return Promise.resolve();
      },
    };
  }
  return {
    get: (key) => SecureStore.getItemAsync(key),
    set: (key, value) => SecureStore.setItemAsync(key, value),
    remove: (key) => SecureStore.deleteItemAsync(key),
  };
}
