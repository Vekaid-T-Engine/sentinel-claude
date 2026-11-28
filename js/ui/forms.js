// SENTINEL — record editor in a native modal <dialog>. Inline validation after a field is left
// (never while typing), full validation on submit, focus moved to the first invalid field.
import { h, icon, clear, nextId, restoreFocus } from '../dom.js';
import { t } from '../i18n.js';
import { ENUMS, LIMITS, validators, riskScore, riskLevel, todayIso } from '../model.js';
import * as store from '../store.js';
import { toast, confirmDialog } from './components.js';

const SPECS = {
  assets: [
    ['form.groupDefine', [
      { key: 'name', kind: 'text', label: 'f.name', required: true, max: LIMITS.title },
      { key: 'type', kind: 'select', label: 'f.type', options: ENUMS.assetType, prefix: 'assetType', def: 'hardware' },
      { key: 'criticality', kind: 'select', label: 'f.criticality', options: ENUMS.criticality, prefix: 'level', def: 'medium' },
    ]],
    ['form.groupTreat', [
      { key: 'owner', kind: 'text', label: 'f.owner', max: LIMITS.owner },
      { key: 'notes', kind: 'textarea', label: 'f.notes', max: LIMITS.text, hint: 'form.secretHint' },
    ]],
  ],
  risks: [
    ['form.groupDefine', [
      { key: 'title', kind: 'text', label: 'f.title', required: true, max: LIMITS.title },
      { key: 'description', kind: 'textarea', label: 'f.description', max: LIMITS.text },
    ]],
    ['form.groupAssess', [
      { key: 'likelihood', kind: 'scale', label: 'f.likelihood', required: true, prefix: 'scale.likelihood' },
      { key: 'impact', kind: 'scale', label: 'f.impact', required: true, prefix: 'scale.impact' },
      { kind: 'scorePreview' },
    ]],
    ['form.groupTreat', [
      { key: 'status', kind: 'select', label: 'f.status', options: ENUMS.riskStatus, prefix: 'riskStatus', def: 'open' },
      { key: 'treatment', kind: 'select', label: 'f.treatment', options: ENUMS.treatment, prefix: 'treatment', def: 'mitigate' },
      { key: 'owner', kind: 'text', label: 'f.owner', max: LIMITS.owner },
    ]],
    ['form.groupLinks', [
      { key: 'assetIds', kind: 'multi', label: 'f.assets', source: 'assets', empty: 'form.noAssets' },
    ]],
  ],
  incidents: [
    ['form.groupDefine', [
      { key: 'title', kind: 'text', label: 'f.title', required: true, max: LIMITS.title },
      { key: 'occurredOn', kind: 'date', label: 'f.occurredOn', required: true, def: () => todayIso() },
      { key: 'severity', kind: 'select', label: 'f.severity', options: ENUMS.severity, prefix: 'level', def: 'medium' },
      { key: 'status', kind: 'select', label: 'f.status', options: ENUMS.incidentStatus, prefix: 'incidentStatus', def: 'open' },
    ]],
    ['form.groupTreat', [
      { key: 'description', kind: 'textarea', label: 'f.description', max: LIMITS.text, hint: 'form.secretHint' },
      { key: 'actions', kind: 'textarea', label: 'f.actions', max: LIMITS.text },
    ]],
    ['form.groupLinks', [
      { key: 'assetIds', kind: 'multi', label: 'f.assets', source: 'assets', empty: 'form.noAssets' },
      { key: 'riskIds', kind: 'multi', label: 'f.risks', source: 'risks', empty: 'form.noRisks' },
    ]],
  ],
  tasks: [
    ['form.groupDefine', [
      { key: 'title', kind: 'text', label: 'f.title', required: true, max: LIMITS.title },
      { key: 'riskId', kind: 'riskSelect', label: 'f.risk', required: true },
    ]],
    ['form.groupTreat', [
      { key: 'status', kind: 'select', label: 'f.status', options: ENUMS.taskStatus, prefix: 'taskStatus', def: 'todo' },
      { key: 'dueDate', kind: 'date', label: 'f.dueDate' },
      { key: 'owner', kind: 'text', label: 'f.owner', max: LIMITS.owner },
      { key: 'notes', kind: 'textarea', label: 'f.notes', max: LIMITS.text, hint: 'form.secretHint' },
    ]],
  ],
};

const TITLES = {
  assets: ['assets.new', 'assets.editTitle'],
  risks: ['risks.new', 'risks.editTitle'],
  incidents: ['incidents.new', 'incidents.editTitle'],
  tasks: ['tasks.new', 'tasks.editTitle'],
};

function labelOf(rec) {
  return rec.name || rec.title || '';
}

export function openForm(collection, { record = null, preset = {} } = {}) {
  const dlg = document.getElementById('form-dialog');
  const opener = document.activeElement;
  const state = store.getState();
  const initial = { ...preset, ...(record || {}) };
  const controls = {}; // key -> { get(), errEl, focusEl, wrap }
  const touched = new Set();
  let dirty = false;
  let saving = false;

  const formError = h('p', { class: 'form-error', role: 'alert' });
  const saveBtn = h('button', { type: 'submit', class: 'btn btn-primary' }, icon('check'), h('span', { text: t('form.save') }));
  const cancelBtn = h('button', { type: 'button', class: 'btn btn-ghost', text: t('form.cancel') });
  const closeBtn = h('button', { type: 'button', class: 'icon-btn', 'aria-label': t('form.close') }, icon('close'));
  const scorePreview = h('p', { class: 'score-preview', 'aria-live': 'polite' });

  function values() {
    const v = {};
    for (const [k, c] of Object.entries(controls)) v[k] = c.get();
    return v;
  }

  function ctx() {
    const s = store.getState();
    return { assetIds: new Set(s.assets.map((a) => a.id)), riskIds: new Set(s.risks.map((r) => r.id)) };
  }

  function showErrors(errors, only = null) {
    for (const [k, c] of Object.entries(controls)) {
      const code = errors[k];
      const show = code && (!only || only.has(k));
      c.errEl.textContent = show ? t(`err.${code}`) : '';
      c.errEl.hidden = !show;
      c.focusEl.setAttribute('aria-invalid', show ? 'true' : 'false');
      c.wrap.classList.toggle('has-error', Boolean(show));
    }
  }

  function updatePreview() {
    if (!controls.likelihood) return;
    const l = Number(controls.likelihood.get());
    const i = Number(controls.impact.get());
    if (l >= 1 && i >= 1) {
      const score = riskScore(l, i);
      const level = riskLevel(score);
      scorePreview.className = `score-preview lvl-${level}`;
      scorePreview.textContent = t('form.scorePreview', { score, level: t(`level.${level}`) });
    } else {
      scorePreview.className = 'score-preview';
      scorePreview.textContent = '';
    }
  }

  function field(spec) {
    if (spec.kind === 'scorePreview') return scorePreview;
    const id = nextId(spec.key);
    const errId = `${id}-err`;
    const hintId = spec.hint ? `${id}-hint` : null;
    const errEl = h('p', { class: 'field-error', id: errId, hidden: true });
    const describedBy = [hintId, errId].filter(Boolean).join(' ');
    const reqMark = spec.required ? h('span', { class: 'req', text: ` (${t('form.required')})` }) : null;
    const value = initial[spec.key] ?? (typeof spec.def === 'function' ? spec.def() : spec.def) ?? '';
    const hint = spec.hint ? h('p', { class: 'hint', id: hintId }, icon('lock'), h('span', { text: t(spec.hint) })) : null;
    let wrap;
    let input;
    let get;

    if (spec.kind === 'text' || spec.kind === 'date') {
      input = h('input', {
        id, name: spec.key, type: spec.kind, value: String(value), maxlength: spec.max ? String(spec.max) : null,
        autocomplete: 'off', spellcheck: spec.kind === 'text' ? 'true' : null,
        'aria-describedby': describedBy, 'aria-required': spec.required ? 'true' : null,
      });
      get = () => input.value;
      wrap = h('div', { class: 'field' }, h('label', { for: id }, t(spec.label), reqMark), input, hint, errEl);
    } else if (spec.kind === 'textarea') {
      input = h('textarea', { id, name: spec.key, rows: '3', maxlength: String(spec.max), 'aria-describedby': describedBy });
      input.value = String(value);
      get = () => input.value;
      wrap = h('div', { class: 'field' }, h('label', { for: id }, t(spec.label), h('span', { class: 'opt', text: ` (${t('form.optional')})` })), input, hint, errEl);
    } else if (spec.kind === 'select' || spec.kind === 'riskSelect') {
      const opts = spec.kind === 'riskSelect'
        ? [h('option', { value: '', text: t('f.choose') }), ...state.risks.map((r) => h('option', { value: r.id, text: labelOf(r) }))]
        : spec.options.map((o) => h('option', { value: o, text: t(`${spec.prefix}.${o}`) }));
      input = h('select', { id, name: spec.key, 'aria-describedby': describedBy, 'aria-required': spec.required ? 'true' : null }, opts);
      input.value = String(value);
      get = () => input.value;
      wrap = h('div', { class: 'field' }, h('label', { for: id }, t(spec.label), reqMark), input, errEl);
    } else if (spec.kind === 'scale') {
      const meaning = h('p', { class: 'scale-meaning', 'aria-hidden': 'true' });
      const radios = [1, 2, 3, 4, 5].map((n) => {
        const r = h('input', { type: 'radio', name: `${id}-r`, value: String(n), checked: Number(value) === n });
        return h('label', { class: 'seg' }, r, h('span', { class: 'seg-num', 'aria-hidden': 'true', text: String(n) }), h('span', { class: 'sr-only', text: t(`${spec.prefix}.${n}`) }));
      });
      const setMeaning = () => {
        const v = get();
        meaning.textContent = v ? t(`${spec.prefix}.${v}`) : '';
      };
      get = () => {
        const c = radios.map((l) => l.querySelector('input')).find((r) => r.checked);
        return c ? Number(c.value) : '';
      };
      input = radios[0].querySelector('input');
      const fs = h('fieldset', { class: 'scale', 'aria-describedby': errId },
        h('legend', {}, t(spec.label), reqMark), h('div', { class: 'segs' }, radios), meaning, errEl);
      fs.addEventListener('change', () => { setMeaning(); updatePreview(); });
      wrap = fs;
      setTimeout(setMeaning, 0);
      controls[spec.key] = { get, errEl, focusEl: input, wrap, group: fs };
      return wrap;
    } else if (spec.kind === 'multi') {
      const items = state[spec.source];
      const selected = new Set(Array.isArray(value) ? value : []);
      const boxes = items.map((rec) => {
        const cid = nextId('c');
        return h('div', { class: 'check' },
          h('input', { type: 'checkbox', id: cid, value: rec.id, checked: selected.has(rec.id) }),
          h('label', { for: cid, text: labelOf(rec) }));
      });
      get = () => boxes.map((b) => b.querySelector('input')).filter((c) => c.checked).map((c) => c.value);
      const fs = h('fieldset', { class: 'multi', 'aria-describedby': errId },
        h('legend', { text: t(spec.label) }),
        boxes.length ? h('div', { class: 'checks' }, boxes) : h('p', { class: 'muted', text: t(spec.empty) }),
        errEl);
      input = boxes[0] ? boxes[0].querySelector('input') : fs;
      controls[spec.key] = { get, errEl, focusEl: input, wrap: fs };
      return fs;
    }
    controls[spec.key] = { get, errEl, focusEl: input, wrap };
    return wrap;
  }

  const body = h('div', { class: 'sheet-body' },
    SPECS[collection].map(([legend, fields]) => h('fieldset', { class: 'group' },
      h('legend', { class: 'group-legend', text: t(legend) }),
      fields.map(field))));

  const form = h('form', { class: 'sheet-form', novalidate: true },
    h('header', { class: 'sheet-head' },
      h('h2', { id: 'form-title', text: t(TITLES[collection][record ? 1 : 0]) }),
      closeBtn),
    body,
    h('footer', { class: 'sheet-foot' }, formError, h('div', { class: 'actions' }, cancelBtn, saveBtn)));

  // Validate a field once the user leaves it — not while typing.
  form.addEventListener('focusout', (e) => {
    const key = Object.keys(controls).find((k) => controls[k].wrap.contains(e.target));
    if (!key) return;
    // For groups, wait until focus leaves the whole group.
    if (e.relatedTarget && controls[key].wrap.contains(e.relatedTarget)) return;
    touched.add(key);
    showErrors(validators[collection](values(), ctx()).errors, touched);
  });
  form.addEventListener('input', (e) => {
    dirty = true;
    // Once shown, an error disappears as soon as the value becomes valid.
    const key = Object.keys(controls).find((k) => controls[k].wrap.contains(e.target));
    if (key && controls[key].wrap.classList.contains('has-error')) {
      showErrors(validators[collection](values(), ctx()).errors, touched);
    }
  });
  form.addEventListener('change', () => { dirty = true; });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (saving) return;
    const res = validators[collection](values(), ctx());
    for (const k of Object.keys(controls)) touched.add(k);
    showErrors(res.errors);
    if (!res.ok) {
      formError.textContent = t('form.fixErrors');
      const first = Object.keys(controls).find((k) => res.errors[k]);
      controls[first].focusEl.focus();
      return;
    }
    formError.textContent = '';
    saving = true;
    saveBtn.disabled = true;
    saveBtn.lastChild.textContent = t('form.saving');
    try {
      const out = await store.save(collection, values(), record ? record.id : null);
      if (!out.ok) {
        showErrors(out.errors);
        formError.textContent = out.errors._form ? t(`err.${out.errors._form}`) : t('form.fixErrors');
        saving = false;
        saveBtn.disabled = false;
        saveBtn.lastChild.textContent = t('form.save');
        return;
      }
      saveBtn.lastChild.textContent = t('form.saved');
      dirty = false;
      close();
      toast(t('form.saved'));
    } catch (err) {
      console.error(err);
      formError.textContent = t('err.storage');
      saving = false;
      saveBtn.disabled = false;
      saveBtn.lastChild.textContent = t('form.save');
    }
  });

  async function requestClose() {
    if (dirty && !saving) {
      const discard = await confirmDialog({ title: t('form.discardTitle'), lines: [t('form.discardBody')], confirmLabel: t('form.discard') });
      if (!discard) return;
    }
    close();
  }

  function close() {
    dlg.removeEventListener('cancel', onCancel);
    if (dlg.open) dlg.close();
    restoreFocus(opener);
  }

  function onCancel(e) {
    e.preventDefault(); // Escape: same path as Cancel (asks before discarding edits)
    requestClose();
  }

  cancelBtn.addEventListener('click', requestClose);
  closeBtn.addEventListener('click', requestClose);
  dlg.addEventListener('cancel', onCancel);

  clear(dlg).append(form);
  dlg.showModal();
  updatePreview();
  const first = Object.values(controls)[0];
  first.focusEl.focus();
}
