// SENTINEL — minimal IndexedDB adapter. All multi-store writes use ONE transaction (atomic).
import { COLLECTIONS } from './model.js';

const DB_NAME = 'sentinel';
const DB_VERSION = 1;
let dbPromise = null;

function req(r) {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function done(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
    tx.onerror = () => reject(tx.error);
  });
}

export function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const open = indexedDB.open(DB_NAME, DB_VERSION);
    open.onupgradeneeded = () => {
      const db = open.result;
      // v1 schema. Future versions: add `if (event.oldVersion < 2) {...}` steps, never drop data silently.
      for (const c of COLLECTIONS) if (!db.objectStoreNames.contains(c)) db.createObjectStore(c, { keyPath: 'id' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
    };
    open.onsuccess = () => {
      const db = open.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    open.onerror = () => reject(open.error);
    open.onblocked = () => reject(new Error('IndexedDB upgrade blocked by another tab'));
  });
  return dbPromise;
}

export async function loadAll() {
  const db = await openDb();
  const tx = db.transaction(COLLECTIONS, 'readonly');
  const out = {};
  await Promise.all(COLLECTIONS.map(async (c) => { out[c] = await req(tx.objectStore(c).getAll()); }));
  return out;
}

// ops: [{ store, put?: record, del?: id }] applied atomically.
export async function apply(ops) {
  const db = await openDb();
  const stores = [...new Set(ops.map((o) => o.store))];
  const tx = db.transaction(stores, 'readwrite');
  for (const o of ops) {
    const s = tx.objectStore(o.store);
    if (o.put) s.put(o.put);
    else if (o.del) s.delete(o.del);
  }
  await done(tx);
}

// Replace every collection in a single transaction: either all data is replaced or nothing changes.
export async function replaceAll(data) {
  const db = await openDb();
  const tx = db.transaction(COLLECTIONS, 'readwrite');
  for (const c of COLLECTIONS) {
    const s = tx.objectStore(c);
    s.clear();
    for (const r of data[c] || []) s.put(r);
  }
  await done(tx);
}

export async function getMeta(key) {
  const db = await openDb();
  const row = await req(db.transaction('meta').objectStore('meta').get(key));
  return row ? row.value : undefined;
}

export async function setMeta(key, value) {
  const db = await openDb();
  const tx = db.transaction('meta', 'readwrite');
  tx.objectStore('meta').put({ key, value });
  await done(tx);
}
