// SENTINEL — domain model: schemas, validation, scoring, derived summary.
// Pure module: no DOM, no storage. Shared by the UI, the backup validator and unit tests.

export const SCHEMA_VERSION = 1;

export const ENUMS = Object.freeze({
  assetType: ['hardware', 'software', 'cloud', 'data', 'network', 'people', 'other'],
  criticality: ['low', 'medium', 'high', 'critical'],
  riskStatus: ['open', 'mitigating', 'accepted', 'closed'],
  treatment: ['mitigate', 'accept', 'transfer', 'avoid'],
  severity: ['low', 'medium', 'high', 'critical'],
  incidentStatus: ['open', 'investigating', 'contained', 'resolved'],
  taskStatus: ['todo', 'in_progress', 'done'],
});

export const LIMITS = Object.freeze({
  title: 120,
  owner: 80,
  text: 2000,
  links: 50,
  recordsPerCollection: 5000,
});

export const COLLECTIONS = Object.freeze(['assets', 'risks', 'incidents', 'tasks']);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

// Patterns that very likely indicate a credential. SENTINEL stores data unencrypted,
// so we refuse to save them (see SECURITY.md). Deliberately conservative to limit false positives.
const SECRET_PATTERNS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bAKIA[0-9A-Z]{16}\b/, // AWS access key id
  /\bgh[pousr]_[A-Za-z0-9]{36,}\b/, // GitHub tokens
  /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/, // Slack tokens
  /\bsk-[A-Za-z0-9_-]{20,}\b/, // common API secret key prefix
  /\bAIza[0-9A-Za-z_-]{35}\b/, // Google API key
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/, // JWT
  /\b(pass(word|wd)?|mot de passe|mdp|pwd|secret|api[_ -]?key|token)\s*[:=]\s*\S{4,}/i,
];

export function looksLikeSecret(text) {
  if (typeof text !== 'string' || text.length === 0) return false;
  return SECRET_PATTERNS.some((re) => re.test(text));
}

export function isUuid(v) {
  return typeof v === 'string' && UUID_RE.test(v);
}

export function isIsoDate(v) {
  if (typeof v !== 'string') return false;
  const m = DATE_RE.exec(v);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < 1970 || y > 2999 || mo < 1 || mo > 12 || d < 1) return false;
  const dim = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return d <= dim;
}

export function isIsoTimestamp(v) {
  return typeof v === 'string' && ISO_RE.test(v) && !Number.isNaN(Date.parse(v));
}

// Remove control characters (keep \n and \t for multiline text), normalise, trim.
export function cleanText(v, multiline = false) {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') return null; // wrong type → caller reports error
  // eslint-disable-next-line no-control-regex -- intentional: these characters are what we strip
  const ctrl = multiline ? /[\u0000-\u0008\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g;
  // Also strip bidirectional override/isolate controls (display spoofing, "Trojan Source").
  return v.normalize('NFC').replace(/\r\n?/g, '\n').replace(ctrl, '').replace(/[\u202A-\u202E\u2066-\u2069]/g, '').trim();
}

// ---------- Risk scoring ----------
export function riskScore(likelihood, impact) {
  if (!isScale(likelihood) || !isScale(impact)) {
    throw new RangeError('likelihood and impact must be integers between 1 and 5');
  }
  return likelihood * impact;
}

// Bands documented in README: 1–4 low, 5–9 medium, 10–14 high, 15–25 critical.
export function riskLevel(score) {
  if (!Number.isInteger(score) || score < 1 || score > 25) throw new RangeError('score out of range');
  if (score <= 4) return 'low';
  if (score <= 9) return 'medium';
  if (score <= 14) return 'high';
  return 'critical';
}

function isScale(n) {
  return Number.isInteger(n) && n >= 1 && n <= 5;
}

function toInt(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && /^\s*\d+\s*$/.test(v)) return Number(v);
  return NaN;
}

// ---------- Field validators ----------
function textField(errors, out, input, key, { required = false, max, multiline = false }) {
  const v = cleanText(input[key], multiline);
  if (v === null) {
    errors[key] = 'invalidType';
    return;
  }
  if (required && v.length === 0) errors[key] = 'required';
  else if (v.length > max) errors[key] = 'tooLong';
  else if (looksLikeSecret(v)) errors[key] = 'secret';
  out[key] = v;
}

function enumField(errors, out, input, key, values, fallback) {
  const v = input[key] === undefined || input[key] === '' ? fallback : input[key];
  if (!values.includes(v)) errors[key] = 'invalidChoice';
  out[key] = v;
}

function scaleField(errors, out, input, key) {
  const n = toInt(input[key]);
  if (!isScale(n)) errors[key] = 'invalidRange';
  out[key] = n;
}

function dateField(errors, out, input, key, { required = false } = {}) {
  const v = input[key] === undefined || input[key] === null ? '' : input[key];
  if (v === '') {
    if (required) errors[key] = 'required';
    out[key] = '';
    return;
  }
  if (!isIsoDate(v)) errors[key] = 'invalidDate';
  out[key] = v;
}

function idListField(errors, out, input, key, validIds) {
  const raw = input[key] === undefined ? [] : input[key];
  if (!Array.isArray(raw)) {
    errors[key] = 'invalidType';
    out[key] = [];
    return;
  }
  const uniq = [...new Set(raw)];
  if (uniq.length > LIMITS.links) errors[key] = 'tooMany';
  else if (!uniq.every(isUuid)) errors[key] = 'invalidRef';
  else if (validIds && !uniq.every((id) => validIds.has(id))) errors[key] = 'invalidRef';
  out[key] = uniq;
}

// Each validator builds a NEW object from an explicit allow-list of fields (no mass assignment).
// ctx: { assetIds:Set, riskIds:Set } for referential checks (optional).
export const validators = {
  assets(input) {
    const errors = {};
    const out = {};
    textField(errors, out, input, 'name', { required: true, max: LIMITS.title });
    enumField(errors, out, input, 'type', ENUMS.assetType, 'other');
    enumField(errors, out, input, 'criticality', ENUMS.criticality, 'medium');
    textField(errors, out, input, 'owner', { max: LIMITS.owner });
    textField(errors, out, input, 'notes', { max: LIMITS.text, multiline: true });
    return result(out, errors);
  },
  risks(input, ctx = {}) {
    const errors = {};
    const out = {};
    textField(errors, out, input, 'title', { required: true, max: LIMITS.title });
    textField(errors, out, input, 'description', { max: LIMITS.text, multiline: true });
    scaleField(errors, out, input, 'likelihood');
    scaleField(errors, out, input, 'impact');
    enumField(errors, out, input, 'status', ENUMS.riskStatus, 'open');
    enumField(errors, out, input, 'treatment', ENUMS.treatment, 'mitigate');
    textField(errors, out, input, 'owner', { max: LIMITS.owner });
    idListField(errors, out, input, 'assetIds', ctx.assetIds);
    return result(out, errors);
  },
  incidents(input, ctx = {}) {
    const errors = {};
    const out = {};
    textField(errors, out, input, 'title', { required: true, max: LIMITS.title });
    dateField(errors, out, input, 'occurredOn', { required: true });
    enumField(errors, out, input, 'severity', ENUMS.severity, 'medium');
    enumField(errors, out, input, 'status', ENUMS.incidentStatus, 'open');
    textField(errors, out, input, 'description', { max: LIMITS.text, multiline: true });
    textField(errors, out, input, 'actions', { max: LIMITS.text, multiline: true });
    idListField(errors, out, input, 'assetIds', ctx.assetIds);
    idListField(errors, out, input, 'riskIds', ctx.riskIds);
    return result(out, errors);
  },
  tasks(input, ctx = {}) {
    const errors = {};
    const out = {};
    textField(errors, out, input, 'title', { required: true, max: LIMITS.title });
    const rid = input.riskId;
    if (rid === undefined || rid === null || rid === '') errors.riskId = 'required';
    else if (!isUuid(rid) || (ctx.riskIds && !ctx.riskIds.has(rid))) errors.riskId = 'invalidRef';
    out.riskId = typeof rid === 'string' ? rid : '';
    enumField(errors, out, input, 'status', ENUMS.taskStatus, 'todo');
    dateField(errors, out, input, 'dueDate');
    textField(errors, out, input, 'owner', { max: LIMITS.owner });
    textField(errors, out, input, 'notes', { max: LIMITS.text, multiline: true });
    return result(out, errors);
  },
};

// Allowed keys of a stored record (domain fields + metadata). Used to reject unexpected fields on restore.
export const RECORD_KEYS = Object.freeze({
  assets: ['name', 'type', 'criticality', 'owner', 'notes'],
  risks: ['title', 'description', 'likelihood', 'impact', 'status', 'treatment', 'owner', 'assetIds'],
  incidents: ['title', 'occurredOn', 'severity', 'status', 'description', 'actions', 'assetIds', 'riskIds'],
  tasks: ['title', 'riskId', 'status', 'dueDate', 'owner', 'notes'],
});
export const META_KEYS = Object.freeze(['id', 'createdAt', 'updatedAt', 'sample']);

function result(value, errors) {
  return { ok: Object.keys(errors).length === 0, value, errors };
}

// ---------- Derived summary (dashboard + report) ----------
export function todayIso(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isTaskOverdue(task, today) {
  return task.status !== 'done' && Boolean(task.dueDate) && task.dueDate < today;
}

export function summarize(data, today = todayIso()) {
  const { assets = [], risks = [], incidents = [], tasks = [] } = data;
  const activeRisks = risks.filter((r) => r.status !== 'closed');
  const byLevel = { low: 0, medium: 0, high: 0, critical: 0 };
  // heat[likelihood-1][impact-1] = count of non-closed risks
  const heat = Array.from({ length: 5 }, () => Array(5).fill(0));
  for (const r of activeRisks) {
    byLevel[riskLevel(riskScore(r.likelihood, r.impact))] += 1;
    heat[r.likelihood - 1][r.impact - 1] += 1;
  }
  const openIncidents = incidents.filter((i) => i.status !== 'resolved');
  const tasksDone = tasks.filter((t) => t.status === 'done').length;
  return {
    assets: {
      total: assets.length,
      critical: assets.filter((a) => a.criticality === 'critical').length,
    },
    risks: {
      total: risks.length,
      active: activeRisks.length,
      byLevel,
      heat,
      untreated: activeRisks.filter((r) => !tasks.some((t) => t.riskId === r.id)).length,
    },
    incidents: {
      total: incidents.length,
      open: openIncidents.length,
      openHighOrCritical: openIncidents.filter((i) => i.severity === 'high' || i.severity === 'critical').length,
    },
    tasks: {
      total: tasks.length,
      done: tasksDone,
      open: tasks.length - tasksDone,
      overdue: tasks.filter((t) => isTaskOverdue(t, today)).length,
      // null when there is nothing to measure: never display a fabricated 0 % or 100 %.
      completion: tasks.length ? Math.round((tasksDone / tasks.length) * 100) : null,
    },
    sampleCount: [...assets, ...risks, ...incidents, ...tasks].filter((r) => r.sample === true).length,
  };
}
