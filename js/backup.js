// SENTINEL — versioned JSON backup: export + strict, side-effect-free validation for restore.
// parseBackup never touches storage: the caller only writes when { ok: true }.

import {
  SCHEMA_VERSION, COLLECTIONS, LIMITS, RECORD_KEYS, META_KEYS,
  validators, isUuid, isIsoTimestamp, todayIso,
} from './model.js';

export const BACKUP_APP = 'sentinel';
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
const TOP_KEYS = ['app', 'schemaVersion', 'exportedAt', 'data'];

export function buildBackup(data, now = new Date()) {
  const out = { app: BACKUP_APP, schemaVersion: SCHEMA_VERSION, exportedAt: now.toISOString(), data: {} };
  for (const c of COLLECTIONS) {
    out.data[c] = (data[c] || []).map((r) => pick(r, [...META_KEYS, ...RECORD_KEYS[c]]));
  }
  return out;
}

export function backupFileName(now = new Date()) {
  return `sentinel-backup-${todayIso(now)}.json`; // local calendar date
}

function pick(obj, keys) {
  const o = {};
  for (const k of keys) if (Object.prototype.hasOwnProperty.call(obj, k) && obj[k] !== undefined) o[k] = obj[k];
  return o;
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
}

function fail(code, detail = '') {
  return { ok: false, code, detail };
}

// Future migrations: add `if (version === 1) obj = migrate1to2(obj)` here, keep each step tested.
function migrate(obj) {
  return obj;
}

export function parseBackup(text) {
  if (typeof text !== 'string') return fail('notText');
  // Byte length check (UTF-8) before parsing to bound memory/CPU.
  if (new TextEncoder().encode(text).length > MAX_BACKUP_BYTES) return fail('tooLarge');
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    return fail('invalidJson');
  }
  if (!isPlainObject(obj)) return fail('invalidShape');
  const extra = Object.keys(obj).filter((k) => !TOP_KEYS.includes(k));
  if (extra.length) return fail('unexpectedField', extra[0]);
  if (obj.app !== BACKUP_APP) return fail('wrongApp');
  if (!Number.isInteger(obj.schemaVersion) || obj.schemaVersion < 1) return fail('invalidVersion');
  if (obj.schemaVersion > SCHEMA_VERSION) return fail('newerVersion', String(obj.schemaVersion));
  if (!isIsoTimestamp(obj.exportedAt)) return fail('invalidShape', 'exportedAt');
  obj = migrate(obj);
  if (!isPlainObject(obj.data)) return fail('invalidShape', 'data');
  const dataKeys = Object.keys(obj.data);
  const unknown = dataKeys.filter((k) => !COLLECTIONS.includes(k));
  if (unknown.length) return fail('unexpectedField', `data.${unknown[0]}`);
  for (const c of COLLECTIONS) {
    if (!Array.isArray(obj.data[c])) return fail('invalidShape', `data.${c}`);
    if (obj.data[c].length > LIMITS.recordsPerCollection) return fail('tooMany', `data.${c}`);
  }

  const ids = new Set();
  const assetIds = new Set();
  const riskIds = new Set();
  // First pass: metadata + id uniqueness, so references can be checked regardless of order.
  for (const c of COLLECTIONS) {
    for (let i = 0; i < obj.data[c].length; i += 1) {
      const r = obj.data[c][i];
      const where = `data.${c}[${i}]`;
      if (!isPlainObject(r)) return fail('invalidRecord', where);
      const allowed = [...META_KEYS, ...RECORD_KEYS[c]];
      const bad = Object.keys(r).find((k) => !allowed.includes(k));
      if (bad) return fail('unexpectedField', `${where}.${bad}`);
      if (!isUuid(r.id)) return fail('invalidRecord', `${where}.id`);
      if (ids.has(r.id)) return fail('duplicateId', `${where}.id`);
      ids.add(r.id);
      if (!isIsoTimestamp(r.createdAt) || !isIsoTimestamp(r.updatedAt)) return fail('invalidRecord', `${where}.createdAt`);
      if (r.sample !== undefined && typeof r.sample !== 'boolean') return fail('invalidRecord', `${where}.sample`);
      if (c === 'assets') assetIds.add(r.id);
      if (c === 'risks') riskIds.add(r.id);
    }
  }
  // Second pass: domain validation with the same rules as the forms + referential integrity.
  const data = {};
  for (const c of COLLECTIONS) {
    data[c] = [];
    for (let i = 0; i < obj.data[c].length; i += 1) {
      const r = obj.data[c][i];
      const res = validators[c](r, { assetIds, riskIds });
      if (!res.ok) {
        const [field, code] = Object.entries(res.errors)[0];
        return fail((code === 'invalidRef' || (code === 'required' && field === 'riskId')) ? 'brokenLink' : 'invalidRecord', `data.${c}[${i}].${field}`);
      }
      const rec = { id: r.id, createdAt: r.createdAt, updatedAt: r.updatedAt, ...res.value };
      if (r.sample === true) rec.sample = true;
      data[c].push(rec);
    }
  }
  return { ok: true, data, counts: Object.fromEntries(COLLECTIONS.map((c) => [c, data[c].length])), exportedAt: obj.exportedAt };
}
