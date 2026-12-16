import { createStore, del, get, set } from 'idb-keyval';
import type { PersistStorage, StorageValue } from 'zustand/middleware';

const db = typeof indexedDB !== 'undefined' ? createStore('sports-app', 'state') : undefined;
const media = typeof indexedDB !== 'undefined' ? createStore('sports-app-media', 'files') : undefined;

/**
 * Saves the app state in IndexedDB (far more room than localStorage, so photos fit),
 * writing at most a few times a second.
 */
export function idbStorage<S>(): PersistStorage<S> {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const pending = new Map<string, StorageValue<S>>();
  const flush = (name: string) => {
    const value = pending.get(name);
    pending.delete(name);
    timers.delete(name);
    if (value !== undefined && db) void set(name, value, db);
  };
  if (typeof window !== 'undefined') {
    const flushAll = () => [...pending.keys()].forEach(flush);
    window.addEventListener('pagehide', flushAll);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushAll();
    });
  }
  return {
    getItem: async (name) => {
      if (!db) return null;
      return ((await get(name, db)) as StorageValue<S> | undefined) ?? null;
    },
    setItem: (name, value) => {
      pending.set(name, value);
      if (!timers.has(name)) timers.set(name, setTimeout(() => flush(name), 250));
    },
    removeItem: async (name) => {
      pending.delete(name);
      if (db) await del(name, db);
    },
  };
}

export async function saveMedia(key: string, blob: Blob): Promise<void> {
  if (media) await set(key, blob, media);
}

export async function loadMedia(key: string): Promise<Blob | undefined> {
  if (!media) return undefined;
  return (await get(key, media)) as Blob | undefined;
}

export async function deleteMedia(key: string): Promise<void> {
  if (media) await del(key, media);
}

export async function clearAll(): Promise<void> {
  if (db) {
    const { clear } = await import('idb-keyval');
    await clear(db);
    if (media) await clear(media);
  }
}

const ACCOUNT_PREFIX = 'acct:';

/** Every saved account on this phone except the signed-in one lives under its own key. */
export async function loadAccounts<T>(): Promise<Record<string, T>> {
  if (!db) return {};
  const { entries } = await import('idb-keyval');
  const out: Record<string, T> = {};
  for (const [key, value] of await entries(db)) {
    if (typeof key === 'string' && key.startsWith(ACCOUNT_PREFIX)) out[key.slice(ACCOUNT_PREFIX.length)] = value as T;
  }
  return out;
}

export async function saveAccount<T>(id: string, data: T): Promise<void> {
  if (db) await set(ACCOUNT_PREFIX + id, data, db);
}

export async function removeAccount(id: string): Promise<void> {
  if (db) await del(ACCOUNT_PREFIX + id, db);
}
