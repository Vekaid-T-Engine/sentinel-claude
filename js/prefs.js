// SENTINEL — per-device UI preferences only (language, theme, notice dismissed).
// Never business data. Storage access can throw (private mode): always guarded.
const KEY = 'sentinel.prefs.v1';
const DEFAULTS = { lang: null, theme: 'system', privacyAck: false };
const ALLOWED = { lang: ['fr', 'en', null], theme: ['system', 'light', 'dark'], privacyAck: [true, false] };

export function readPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    const out = { ...DEFAULTS };
    for (const k of Object.keys(DEFAULTS)) if (ALLOWED[k].includes(raw[k])) out[k] = raw[k];
    return out;
  } catch {
    return { ...DEFAULTS };
  }
}

export function writePrefs(patch) {
  const next = { ...readPrefs(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* preference not persisted: acceptable, UI still works */
  }
  return next;
}
