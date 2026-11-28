// SENTINEL — minimal IndexedDB adapter. All multi-store writes use ONE transaction (atomic).
import { COLLECTIONS } from './model.js';
import { applyOps } from './integrity.js';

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
      db.onversionchange = () => { db.close(); dbPromise = null; }; // reopen on next use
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

function write(tx, ops) {
  try {
    for (const o of ops) {
      const st = tx.objectStore(o.store);
      if (o.put) st.put(o.put);
      else if (o.del) st.delete(o.del);
    }
  } catch (e) {
    tx.abort(); // nothing is committed
    throw e;
  }
}

// Read-validate-write in ONE readwrite transaction: plan(currentData) -> { ops, result }.
// If plan throws, the transaction is aborted and the error is rethrown: nothing changes.
export async function mutate(plan) {
  const db = await openDb();
  const tx = db.transaction(COLLECTIONS, 'readwrite');
  const data = {};
  let out = { ops: [] };
  let failure = null;
  let pending = COLLECTIONS.length;
  for (const c of COLLECTIONS) {
    const r = tx.objectStore(c).getAll();
    r.onsuccess = () => {
      data[c] = r.result;
      pending -= 1;
      if (pending) return;
      try {
        out = plan(data);
        write(tx, out.ops);
      } catch (e) {
        failure = e;
        try { tx.abort(); } catch { /* already aborted */ }
      }
    };
  }
  try {
    await done(tx);
  } catch (e) {
    throw failure || e;
  }
  if (failure) throw failure;
  return { data: applyOps(data, out.ops), result: out.result };
}

// Replace every collection in a single transaction: either all data is replaced or nothing changes.
export async function replaceAll(data) {
  const db = await openDb();
  const tx = db.transaction(COLLECTIONS, 'readwrite');
  try {
    for (const c of COLLECTIONS) {
      const s = tx.objectStore(c);
      s.clear();
      for (const r of data[c] || []) s.put(r);
    }
  } catch (e) {
    tx.abort();
    throw e;
  }
  await done(tx);
}
