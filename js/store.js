// SENTINEL — application store: in-memory mirror of IndexedDB + validated mutations.
import { COLLECTIONS, validators } from './model.js';
import { planRemoval, applyOps } from './integrity.js';
import * as db from './db.js';
import { buildSample } from './sample.js';

let state = Object.fromEntries(COLLECTIONS.map((c) => [c, []]));
const listeners = new Set();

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

export async function init() {
  state = await db.loadAll();
  emit();
}

export function linkContext(data = state) {
  return { assetIds: new Set(data.assets.map((a) => a.id)), riskIds: new Set(data.risks.map((r) => r.id)) };
}

export function find(collection, id) {
  return state[collection].find((r) => r.id === id);
}

function newId() {
  return crypto.randomUUID();
}

// Returns { ok:true, record } or { ok:false, errors }. Nothing is written when validation fails.
export async function save(collection, input, id = null) {
  const res = validators[collection](input, linkContext());
  if (!res.ok) return { ok: false, errors: res.errors };
  const now = new Date().toISOString();
  const existing = id ? find(collection, id) : null;
  if (id && !existing) return { ok: false, errors: { _form: 'notFound' } };
  const record = existing
    ? { ...res.value, id: existing.id, createdAt: existing.createdAt, updatedAt: now, ...(existing.sample ? { sample: true } : {}) }
    : { ...res.value, id: newId(), createdAt: now, updatedAt: now };
  const ops = [{ store: collection, put: record }];
  await db.apply(ops);
  state = applyOps(state, ops);
  emit();
  return { ok: true, record };
}

export function removalImpact(collection, id) {
  return planRemoval(state, collection, [id]).impact;
}

export async function remove(collection, id) {
  const { ops, impact } = planRemoval(state, collection, [id]);
  await db.apply(ops);
  state = applyOps(state, ops);
  emit();
  return impact;
}

export async function loadSample(lang) {
  const sample = buildSample(new Date(), lang);
  const ops = [];
  for (const c of COLLECTIONS) for (const r of sample[c]) ops.push({ store: c, put: r });
  await db.apply(ops);
  state = applyOps(state, ops);
  emit();
}

export function sampleRemovalImpact() {
  return planSampleRemoval().impact;
}

function planSampleRemoval() {
  // Remove sample records in dependency order on a working copy so cascades include user records linked to them.
  let data = state;
  const all = [];
  const impact = { removed: 0, tasksDeleted: 0, risksUnlinked: 0, incidentsUnlinked: 0 };
  for (const c of ['tasks', 'incidents', 'risks', 'assets']) {
    const ids = data[c].filter((r) => r.sample === true).map((r) => r.id);
    if (!ids.length) continue;
    const plan = planRemoval(data, c, ids);
    for (const k of Object.keys(impact)) impact[k] += plan.impact[k];
    all.push(...plan.ops);
    data = applyOps(data, plan.ops);
  }
  return { ops: all, impact, data };
}

export async function clearSample() {
  const { ops, data } = planSampleRemoval();
  if (!ops.length) return;
  await db.replaceAll(data); // single transaction
  state = data;
  emit();
}

export async function restore(validData) {
  await db.replaceAll(validData);
  state = await db.loadAll();
  emit();
}

export async function eraseAll() {
  await db.replaceAll(Object.fromEntries(COLLECTIONS.map((c) => [c, []])));
  state = Object.fromEntries(COLLECTIONS.map((c) => [c, []]));
  emit();
}
