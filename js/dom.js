// SENTINEL — safe DOM builder. User data is ONLY ever inserted as text nodes / attribute values.
// No innerHTML, no inline event attributes, no javascript: URLs.

const SVG_NS = 'http://www.w3.org/2000/svg';
const BLOCKED_ATTR = /^on./i; // onclick, onerror… ('on' alone is the listener map)

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (BLOCKED_ATTR.test(k)) throw new Error(`Inline handler attribute refused: ${k}`);
    if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else if (k === 'text') el.textContent = v;
    else if (k === 'href') el.setAttribute('href', safeHref(v));
    else if (k in el && typeof v !== 'string' && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  append(el, children);
  return el;
}

export function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

function safeHref(v) {
  const s = String(v);
  // Only in-app hash routes, relative files and blob URLs created by the app.
  if (s.startsWith('#') || s.startsWith('blob:') || /^[\w./-]+(\?[\w=&.-]*)?$/.test(s)) return s;
  return '#/';
}

export function icon(name, cls = 'ic') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

export function clear(el) {
  el.replaceChildren();
  return el;
}

// Focus continuity across re-renders: interactive elements carry a stable data-key.
export function restoreFocus(el, fallbackSelector = '#page-title') {
  if (el && document.contains(el) && !el.closest('dialog:not([open])')) {
    el.focus();
    return;
  }
  const key = el && el.dataset ? el.dataset.key : null;
  const same = key ? document.querySelector(`[data-key="${CSS.escape(key)}"]`) : null;
  const target = same || document.querySelector(fallbackSelector);
  if (target) target.focus();
}

let uid = 0;
export function nextId(prefix = 'f') {
  uid += 1;
  return `${prefix}-${uid}`;
}
