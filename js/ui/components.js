// SENTINEL — shared UI components: toasts, confirm dialog, badges, headers, empty states.
import { h, icon, clear, restoreFocus } from '../dom.js';
import { t } from '../i18n.js';
import { riskLevel, riskScore } from '../model.js';

// Keep Tab / Shift+Tab cycling inside an open modal dialog (the browser would otherwise move
// focus to its own UI after the last control).
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
export function trapFocus(dlg) {
  if (dlg.dataset.trap) return;
  dlg.dataset.trap = '1';
  dlg.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    // Radio groups are one tab stop (the checked radio, else the first of the group).
    const tabbable = [...dlg.querySelectorAll(FOCUSABLE)].filter((el) => el.type !== 'radio'
      || (el.form || dlg).querySelector(`input[name="${CSS.escape(el.name)}"]:checked`) === el
      || (!el.form?.querySelector(`input[name="${CSS.escape(el.name)}"]:checked`) && dlg.querySelector(`input[name="${CSS.escape(el.name)}"]`) === el));
    if (!tabbable.length) return;
    const first = tabbable[0];
    const last = tabbable[tabbable.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
}

export const nameOf = (rec) => (rec ? rec.name || rec.title : '');

export function toast(message, { action } = {}) {
  const region = document.getElementById('toasts');
  const el = h('div', { class: 'toast' }, h('span', { text: message }));
  if (action) {
    el.append(h('button', { type: 'button', class: 'btn btn-small', text: action.label, on: { click: action.run } }));
  }
  region.append(el);
  const ttl = action ? 12000 : 3800;
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 250);
  }, ttl);
}

// Accessible confirmation using the native <dialog> (focus trap + Escape handled by the browser).
export function confirmDialog({ title, lines = [], confirmLabel, danger = true }) {
  const dlg = document.getElementById('confirm-dialog');
  const opener = document.activeElement;
  return new Promise((resolve) => {
    const cancelBtn = h('button', { type: 'button', class: 'btn btn-ghost', text: t('form.cancel'), value: 'cancel' });
    const okBtn = h('button', { type: 'button', class: danger ? 'btn btn-danger' : 'btn btn-primary', text: confirmLabel, value: 'ok' });
    clear(dlg).append(
      h('h2', { id: 'confirm-title', class: 'confirm-title', text: title }),
      h('div', { id: 'confirm-body', class: 'confirm-body' }, lines.filter(Boolean).map((l) => h('p', { text: l }))),
      h('div', { class: 'actions' }, cancelBtn, okBtn),
    );
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      if (dlg.open) dlg.close();
      // Let the caller re-render first, then restore focus to the same logical control.
      resolve(val);
      setTimeout(() => restoreFocus(opener), 0);
    };
    cancelBtn.addEventListener('click', () => finish(false));
    okBtn.addEventListener('click', () => finish(true));
    dlg.addEventListener('close', () => finish(false), { once: true });
    trapFocus(dlg);
    dlg.showModal();
    cancelBtn.focus(); // safe default: destructive action needs a deliberate choice
  });
}

export function levelBadge(level) {
  return h('span', { class: `badge lvl-${level}` }, h('span', { class: 'dot', 'aria-hidden': 'true' }), t(`level.${level}`));
}

export function scoreChip(risk) {
  const score = riskScore(risk.likelihood, risk.impact);
  const level = riskLevel(score);
  return h('span', { class: `score lvl-${level}`, title: t('risks.score', { score }) },
    h('span', { class: 'score-num', text: String(score) }),
    h('span', { class: 'score-lvl', text: t(`level.${level}`) }),
    h('span', { class: 'sr-only', text: ` — ${t('risks.score', { score })}` }));
}

export function tag(text, cls = '') {
  return h('span', { class: `tag ${cls}`.trim(), text });
}

export function sampleTag(rec) {
  return rec.sample ? tag(t('list.sample'), 'tag-sample') : null;
}

export function pageHeader(title, { intro, actions = [] } = {}) {
  return h('header', { class: 'page-head' },
    h('div', { class: 'page-head-text' },
      h('h1', { id: 'page-title', tabindex: '-1', text: title }),
      intro ? h('p', { class: 'lead', text: intro }) : null),
    actions.length ? h('div', { class: 'page-actions' }, actions) : null);
}

export function emptyState({ iconName, title, body, actions = [] }) {
  return h('section', { class: 'empty' },
    h('div', { class: 'empty-icon' }, icon(iconName)),
    h('h2', { text: title }),
    h('p', { text: body }),
    actions.length ? h('div', { class: 'empty-actions' }, actions) : null);
}

export function button(label, { iconName, cls = 'btn', onClick, type = 'button', ariaLabel } = {}) {
  return h('button', { type, class: cls, 'aria-label': ariaLabel, on: onClick ? { click: onClick } : undefined },
    iconName ? icon(iconName) : null, h('span', { text: label }));
}

export function linkButton(label, href, { iconName, cls = 'btn' } = {}) {
  return h('a', { class: cls, href }, iconName ? icon(iconName) : null, h('span', { text: label }));
}

export function download(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename, class: 'sr-only' });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
