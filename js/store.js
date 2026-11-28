// SENTINEL — application store: in-memory mirror of IndexedDB + validated mutations.
// Every mutation reads the CURRENT database content, validates and writes inside ONE transaction
// (db.mutate), so a stale tab can neither erase another tab's records nor create dangling links.
import { COLLECTIONS, validators } from './model.js';
import { planRemoval, applyOps } from './integrity.js';
import * as db from './db.js';
import { buildSample } from './sample.js';

let state = Object.fromEntries(COLLECTIONS.map((c) => [c, []]));
const listeners = new Set();
// Other tabs/windows of the app are told to reload after each write.
const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('sentinel') : null;

export function getState() {
  return state;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  for (const fn of listeners) fn(state);
}

export async function refresh() {
  state = await db.loadAll();
  emit();
}

// A change from another tab is applied when the user is not typing or editing, so a re-render
// never wipes text being typed (search box) or an open form; it is applied on the next blur.
let remotePending = false;
const busy = () => typeof document !== 'undefined'
  && (document.activeElement?.matches('input:not([type=radio]):not([type=checkbox]):not([type=file]), textarea') || Boolean(document.querySelector('dialog[open]')));
function applyRemote() {
  if (!remotePending || busy()) return;
  remotePending = false;
  refresh();
}

export async function init() {
  if (channel) {
    channel.onmessage = () => { remotePending = true; applyRemote(); };
    document.addEventListener('focusout', () => setTimeout(applyRemote, 0));
  }
  await refresh();
}

function committed(data) {
  state = data;
  if (channel) channel.postMessage('changed');
  emit();
}

export function linkContext(data = state) {
  return { assetIds: new Set(data.assets.map((a) => a.id)), riskIds: new Set(data.risks.map((r) => r.id)) };
}

class Rejected extends Error {
  constructor(errors) { super('rejected'); this.errors = errors; }
}

// Returns { ok:true, record } or { ok:false, errors }. Nothing is written when validation fails.
export async function save(collection, input, id = null) {
  try {
    const { data, result } = await db.mutate((cur) => {
      const res = validators[collection](input, linkContext(cur));
      if (!res.ok) throw new Rejected(res.errors);
      const now = new Date().toISOString();
      const existing = id ? cur[collection].find((r) => r.id === id) : null;
      if (id && !existing) throw new Rejected({ _form: 'notFound' }); // deleted elsewhere: never resurrect
      const record = existing
        ? { ...res.value, id, createdAt: existing.createdAt, updatedAt: now, ...(existing.sample ? { sample: true } : {}) }
        : { ...res.value, id: crypto.randomUUID(), createdAt: now, updatedAt: now };
      return { ops: [{ store: collection, put: record }], result: record };
    });
    committed(data);
    return { ok: true, record: result };
  } catch (e) {
    if (e instanceof Rejected) {
      refresh(); // the screen may be stale: show current data
      return { ok: false, errors: e.errors };
    }
    throw e;
  }
}

export function removalImpact(collection, id) {
  return planRemoval(state, collection, [id]).impact;
}

export async function remove(collection, id) {
  const { data, result } = await db.mutate((cur) => {
    const plan = planRemoval(cur, collection, [id]);
    return { ops: plan.ops, result: plan.impact };
  });
  committed(data);
  return result;
}

export async function loadSample(lang) {
  const sample = buildSample(new Date(), lang);
  const { data } = await db.mutate(() => ({ ops: COLLECTIONS.flatMap((c) => sample[c].map((r) => ({ store: c, put: r }))) }));
  committed(data);
}

export function sampleRemovalImpact() {
  return planSampleRemoval(state).impact;
}

function planSampleRemoval(source) {
  // Remove sample records in dependency order on a working copy so cascades include user records linked to them.
  let data = source;
  const ops = [];
  const impact = { removed: 0, tasksDeleted: 0, risksUnlinked: 0, incidentsUnlinked: 0 };
  for (const c of ['tasks', 'incidents', 'risks', 'assets']) {
    const ids = data[c].filter((r) => r.sample === true).map((r) => r.id);
    if (!ids.length) continue;
    const plan = planRemoval(data, c, ids);
    for (const k of Object.keys(impact)) impact[k] += plan.impact[k];
    ops.push(...plan.ops);
    data = applyOps(data, plan.ops);
  }
  return { ops, impact };
}

export async function clearSample() {
  const { data } = await db.mutate((cur) => ({ ops: planSampleRemoval(cur).ops }));
  committed(data);
}

// Deliberate full replacement (after explicit confirmation): restore and erase.
export async function restore(validData) {
  await db.replaceAll(validData);
  committed(await db.loadAll());
}

export async function eraseAll() {
  await db.replaceAll(Object.fromEntries(COLLECTIONS.map((c) => [c, []])));
  committed(await db.loadAll());
}
