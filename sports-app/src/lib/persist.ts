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
