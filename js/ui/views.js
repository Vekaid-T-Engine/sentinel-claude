// SENTINEL — screens. Every number shown is derived from stored records (see model.summarize).
import { h, icon, clear, append } from '../dom.js';
import { t, formatDate, getLang } from '../i18n.js';
import { ENUMS, summarize, riskScore, riskLevel, isTaskOverdue, todayIso } from '../model.js';
import * as store from '../store.js';
import {
  pageHeader, emptyState, button, linkButton, levelBadge, scoreChip, tag, sampleTag, toast, confirmDialog, download, nameOf,
} from './components.js';
import { openForm } from './forms.js';

const filters = {
  assets: { q: '', status: '' },
  risks: { q: '', status: '' },
  incidents: { q: '', status: '' },
  tasks: { q: '', status: '' },
};

const opts = (e, prefix) => ENUMS[e].map((v) => [v, t(`${prefix}.${v}`)]);
const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const CRIT_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };

function matches(rec, q, fields) {
  if (!q) return true;
  const needle = fold(q.trim());
  return fields.some((f) => fold(rec[f]).includes(needle));
}

// ---------------------------------------------------------------- Dashboard
export function dashboard(root) {
  const s = store.getState();
  const sum = summarize(s, todayIso());
  const total = sum.assets.total + sum.risks.total + sum.incidents.total + sum.tasks.total;
  root.append(pageHeader(t('dash.title'), { intro: total ? t('dash.intro') : null }));

  if (!total) {
    root.append(emptyState({
      iconName: 'mark',
      title: t('dash.emptyTitle'),
      body: t('dash.emptyBody'),
      actions: [
        button(t('dash.emptyCta'), { iconName: 'plus', cls: 'btn btn-primary', onClick: () => openForm('assets') }),
        button(t('dash.sampleCta'), { cls: 'btn btn-ghost', onClick: loadSample }),
      ],
    }), h('p', { class: 'note', text: t('dash.sampleNote') }));
    return;
  }

  if (sum.sampleCount) root.append(sampleBanner(sum.sampleCount));

  const high = sum.risks.byLevel.high + sum.risks.byLevel.critical;
  root.append(h('section', { class: 'kpis', 'aria-label': t('dash.title') },
    kpi('#/assets', t('dash.assets'), sum.assets.total, t('dash.assetsCritical', { n: sum.assets.critical }), 'assets', sum.assets.critical > 0),
    kpi('#/risks', t('dash.risks'), sum.risks.active, t('dash.risksHigh', { n: high }), 'risks', high > 0),
    kpi('#/incidents', t('dash.incidents'), sum.incidents.open, t('dash.incidentsSevere', { n: sum.incidents.openHighOrCritical }), 'incidents', sum.incidents.openHighOrCritical > 0),
    kpi('#/tasks', t('dash.tasks'), sum.tasks.open, t('dash.tasksOverdue', { n: sum.tasks.overdue }), 'tasks', sum.tasks.overdue > 0)));

  const next = [];
  if (sum.tasks.overdue) next.push(['#/tasks?status=overdue', t('dash.nextOverdue', { n: sum.tasks.overdue })]);
  if (sum.risks.untreated) next.push(['#/risks?untreated=1', t('dash.untreated', { n: sum.risks.untreated })]);
  if (sum.incidents.openHighOrCritical) next.push(['#/incidents', t('dash.nextSevere', { n: sum.incidents.openHighOrCritical })]);

  const grid = h('div', { class: 'dash-grid' });
  grid.append(h('section', { class: 'panel panel-heat', 'aria-labelledby': 'heat-title' },
    h('h2', { id: 'heat-title', text: t('dash.heat') }),
    sum.risks.active ? heatTable(sum.risks.heat) : h('p', { class: 'muted', text: t('dash.heatEmpty') })));

  const side = h('div', { class: 'dash-side' });
  if (next.length) {
    side.append(h('section', { class: 'panel', 'aria-labelledby': 'next-title' },
      h('h2', { id: 'next-title', text: t('dash.next') }),
      h('ul', { class: 'next' }, next.map(([href, label]) => h('li', {}, h('a', { href, class: 'next-link' }, h('span', { text: label }), icon('arrow')))))));
  }
  side.append(h('section', { class: 'panel', 'aria-labelledby': 'lvl-title' },
    h('h2', { id: 'lvl-title', text: t('dash.levels') }),
    levelBars(sum.risks.byLevel, sum.risks.active)));
  side.append(h('section', { class: 'panel', 'aria-labelledby': 'prog-title' },
    h('h2', { id: 'prog-title', text: t('dash.completion') }),
    sum.tasks.completion === null
      ? h('p', { class: 'muted', text: t('dash.completionNone') })
      : h('div', { class: 'progress-wrap' },
        h('progress', { max: 100, value: sum.tasks.completion, 'aria-labelledby': 'prog-title prog-text' }),
        h('p', { id: 'prog-text', class: 'num', text: t('dash.completionValue', { n: sum.tasks.done, total: sum.tasks.total, pct: sum.tasks.completion }) }))));
  grid.append(side);
  root.append(grid);
}

function kpi(href, label, value, sub, iconName, alert) {
  return h('a', { class: `kpi${alert ? ' kpi-alert' : ''}`, href },
    h('span', { class: 'kpi-label' }, icon(iconName), h('span', { text: label })),
    h('span', { class: 'kpi-value num', text: String(value) }),
    h('span', { class: 'kpi-sub', text: sub }));
}

function heatTable(heat) {
  const head = h('tr', {}, h('th', { scope: 'col', class: 'heat-corner' }, h('span', { class: 'sr-only', text: `${t('heat.likelihood')} / ${t('heat.impact')}` })),
    [1, 2, 3, 4, 5].map((i) => h('th', { scope: 'col', text: String(i) })));
  const rows = [5, 4, 3, 2, 1].map((l) => h('tr', {},
    h('th', { scope: 'row', text: String(l) }),
    [1, 2, 3, 4, 5].map((i) => {
      const n = heat[l - 1][i - 1];
      const level = riskLevel(l * i);
      const label = t('heat.cell', { l, i, n });
      return h('td', { class: `heat lvl-${level}${n ? ' has' : ''}` },
        n ? h('a', { href: `#/risks?l=${l}&i=${i}`, 'aria-label': label, 'data-key': `heat-${l}-${i}`, text: String(n) })
          : h('span', { class: 'sr-only', text: label }));
    })));
  return h('div', { class: 'heat-wrap' },
    h('p', { class: 'axis axis-y', 'aria-hidden': 'true', text: `${t('heat.likelihood')} ↑` }),
    h('table', { class: 'heat-table' },
      h('caption', { class: 'sr-only', text: t('dash.heatCaption') }),
      h('thead', {}, head), h('tbody', {}, rows)),
    h('p', { class: 'axis axis-x', 'aria-hidden': 'true', text: `${t('heat.impact')} →` }),
    h('p', { class: 'hint-text', text: t('dash.heatCaption') }));
}

function levelBars(byLevel, total) {
  return h('ul', { class: 'bars' }, ['critical', 'high', 'medium', 'low'].map((lvl) => {
    const n = byLevel[lvl];
    const bar = h('span', { class: `bar-fill lvl-${lvl}` });
    bar.style.width = total ? `${Math.round((n / total) * 100)}%` : '0%';
    return h('li', { class: 'bar-row' },
      h('span', { class: 'bar-label', text: t(`level.${lvl}`) }),
      h('span', { class: 'bar-track', 'aria-hidden': 'true' }, bar),
      h('span', { class: 'bar-num num', text: String(n) }));
  }));
}

function sampleBanner(n) {
  return h('div', { class: 'banner banner-sample' },
    h('p', { text: t('dash.sampleActive', { n }) }),
    button(t('dash.sampleRemove'), { cls: 'btn btn-small btn-ghost', onClick: removeSample }));
}

async function loadSample() {
  await store.loadSample(getLang());
  toast(t('data.sampleLoaded'));
}

async function removeSample() {
  const impact = store.sampleRemovalImpact();
  const ok = await confirmDialog({
    title: t('data.sampleRemoveTitle'),
    lines: [t('data.sampleRemoveBody', { n: impact.removed, t: impact.tasksDeleted })],
    confirmLabel: t('dash.sampleRemove'),
  });
  if (!ok) return;
  await store.clearSample();
  toast(t('data.sampleRemoved'));
}

// ---------------------------------------------------------------- Generic list screen
function listScreen(root, cfg, params) {
  const all = store.getState()[cfg.collection];
  const f = filters[cfg.collection];
  // Only known values are accepted from the URL; any extra filter (matrix cell…) starts from "All".
  const fromUrl = params.get('status');
  if (fromUrl !== null) f.status = cfg.statusOptions.some(([v]) => v === fromUrl) ? fromUrl : '';
  const extra = cfg.extraFilter ? cfg.extraFilter(params) : null;
  if (extra) f.status = '';
  const addBtn = cfg.canAdd()
    ? button(t(`${cfg.collection}.add`), { iconName: 'plus', cls: 'btn btn-primary', onClick: () => openForm(cfg.collection) })
    : null;
  root.append(pageHeader(t(`${cfg.collection}.title`), { actions: addBtn ? [addBtn] : [] }));

  if (!all.length) {
    const actions = [];
    if (cfg.canAdd()) actions.push(button(t(`${cfg.collection}.add`), { iconName: 'plus', cls: 'btn btn-primary', onClick: () => openForm(cfg.collection) }));
    else actions.push(linkButton(t('tasks.needRisk'), '#/risks', { iconName: 'arrow', cls: 'btn btn-primary' }));
    root.append(emptyState({ iconName: cfg.icon, title: t(`${cfg.collection}.emptyTitle`), body: t(`${cfg.collection}.emptyBody`), actions }));
    return;
  }

  const searchId = `search-${cfg.collection}`;
  const statusId = `status-${cfg.collection}`;
  const search = h('input', { type: 'search', id: searchId, value: f.q, autocomplete: 'off', 'data-key': searchId });
  const status = h('select', { id: statusId, 'data-key': statusId },
    h('option', { value: '', text: t('list.all') }),
    cfg.statusOptions.map(([v, label]) => h('option', { value: v, text: label })));
  status.value = f.status;
  const count = h('p', { class: 'count num', 'aria-live': 'polite' });
  const list = h('ul', { class: 'cards' });

  const refresh = () => {
    const shown = all
      .filter((r) => matches(r, f.q, cfg.searchFields))
      .filter((r) => !f.status || cfg.statusMatch(r, f.status))
      .filter((r) => !extra || extra.test(r))
      .sort(cfg.sort);
    clear(list);
    if (!shown.length) {
      list.append(h('li', { class: 'no-match' },
        h('p', { text: t('list.noMatch') }),
        button(t('list.clearFilters'), { cls: 'btn btn-ghost btn-small', onClick: clearFilters })));
    } else {
      for (const r of shown) list.append(h('li', {}, cfg.card(r)));
    }
    count.textContent = t('list.count', { n: shown.length, total: all.length });
  };

  function clearFilters() {
    f.q = '';
    f.status = '';
    if (extra) {
      location.hash = `#/${cfg.collection}`;
      return;
    }
    search.value = '';
    status.value = '';
    refresh();
    search.focus();
  }

  let timer;
  search.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => { f.q = search.value; refresh(); }, 120);
  });
  status.addEventListener('change', () => { f.status = status.value; refresh(); });

  append(root, [h('div', { class: 'filters', role: 'search' },
    h('div', { class: 'field field-search' }, h('label', { for: searchId, text: t('list.search') }),
      h('div', { class: 'input-icon' }, icon('search'), search)),
    h('div', { class: 'field' }, h('label', { for: statusId, text: cfg.statusLabel || t('list.filterStatus') }), status)),
  extra ? extra.chip : null, count, list]);
  refresh();
}

function cardActions(collection, rec, extra = []) {
  const name = nameOf(rec);
  return h('div', { class: 'card-actions' },
    extra,
    h('button', { type: 'button', class: 'btn btn-small btn-ghost', 'aria-label': t('list.editNamed', { name }), 'data-key': `edit-${rec.id}`, on: { click: () => openForm(collection, { record: rec }) } },
      icon('edit'), h('span', { class: 'label-wide', text: t('list.edit') })),
    h('button', { type: 'button', class: 'btn btn-small btn-ghost btn-danger-text', 'aria-label': t('list.deleteNamed', { name }), 'data-key': `del-${rec.id}`, on: { click: () => askDelete(collection, rec) } },
      icon('trash'), h('span', { class: 'label-wide', text: t('list.delete') })));
}

async function askDelete(collection, rec) {
  const imp = store.removalImpact(collection, rec.id);
  const ok = await confirmDialog({
    title: t('del.title'),
    lines: [
      t('del.body', { name: nameOf(rec) }),
      imp.tasksDeleted ? t('del.cascadeTasks', { n: imp.tasksDeleted }) : null,
      imp.risksUnlinked ? t('del.unlinkRisks', { n: imp.risksUnlinked }) : null,
      imp.incidentsUnlinked ? t('del.unlinkIncidents', { n: imp.incidentsUnlinked }) : null,
    ],
    confirmLabel: t('del.confirm'),
  });
  if (!ok) return;
  try {
    await store.remove(collection, rec.id);
    toast(t('del.done'));
  } catch (e) {
    console.error(e);
    toast(t('err.storage'));
  }
}

// Card anatomy (iPhone acceptance, 1.0.5): status badges only, then ONE plain details line and
// one optional links line, instead of a wall of tags.
function card(rec, { title, badges = [], details = [], links = [], text, side, actions, cls = '' }) {
  const id = `card-${rec.id}`;
  const line = (parts, c) => (parts.filter(Boolean).length ? h('p', { class: c, text: parts.filter(Boolean).join(' · ') }) : null);
  return h('article', { class: `card ${cls}`.trim(), 'aria-labelledby': id },
    h('h2', { id, class: 'card-title', text: title }),
    h('div', { class: 'card-main' },
      h('div', { class: 'meta' }, sampleTag(rec), badges),
      line(details, 'card-details num'),
      line(links, 'card-links'),
      text ? h('p', { class: 'card-text', text }) : null),
    side ? h('div', { class: 'card-side' }, side) : null,
    actions);
}

function linkedNames(ids, collection) {
  const st = store.getState()[collection];
  return ids.map((id) => nameOf(st.find((r) => r.id === id))).filter(Boolean);
}

// ---------------------------------------------------------------- Assets
export function assets(root, params) {
  const s = store.getState();
  listScreen(root, {
    collection: 'assets', icon: 'assets',
    canAdd: () => true,
    searchFields: ['name', 'owner', 'notes'],
    statusLabel: t('f.criticality'),
    statusOptions: opts('criticality', 'level'),
    statusMatch: (r, v) => r.criticality === v,
    sort: (a, b) => CRIT_ORDER[a.criticality] - CRIT_ORDER[b.criticality] || a.name.localeCompare(b.name),
    card: (a) => {
      const n = s.risks.filter((r) => r.assetIds.includes(a.id)).length;
      return card(a, {
        title: a.name,
        badges: [levelBadge(a.criticality)],
        details: [t(`assetType.${a.type}`), a.owner, n ? t('assets.linkedRisks', { n }) : null],
        text: a.notes,
        actions: cardActions('assets', a),
      });
    },
  }, params);
}

// ---------------------------------------------------------------- Risks
export function risks(root, params) {
  const s = store.getState();
  const l = Number(params.get('l'));
  const i = Number(params.get('i'));
  const heatFilter = l >= 1 && l <= 5 && i >= 1 && i <= 5 && Number.isInteger(l) && Number.isInteger(i);
  listScreen(root, {
    collection: 'risks', icon: 'risks',
    canAdd: () => true,
    searchFields: ['title', 'description', 'owner'],
    statusOptions: opts('riskStatus', 'riskStatus'),
    statusMatch: (r, v) => r.status === v,
    extraFilter: () => {
      const untreated = params.get('untreated') === '1';
      if (!heatFilter && !untreated) return null;
      return {
        test: (r) => r.status !== 'closed' && (untreated ? !s.tasks.some((x) => x.riskId === r.id) : r.likelihood === l && r.impact === i),
        chip: h('p', { class: 'chip-row' }, h('span', { class: 'chip', text: untreated ? t('risks.noTask') : t('risks.filtered', { l, i }) }),
          linkButton(t('list.clearFilters'), '#/risks', { cls: 'btn btn-small btn-ghost' })),
      };
    },
    sort: (a, b) => riskScore(b.likelihood, b.impact) - riskScore(a.likelihood, a.impact) || b.updatedAt.localeCompare(a.updatedAt),
    card: (r) => {
      const tasks = s.tasks.filter((x) => x.riskId === r.id);
      const done = tasks.filter((x) => x.status === 'done').length;
      const assetsN = linkedNames(r.assetIds, 'assets');
      return card(r, {
        title: r.title,
        cls: r.status === 'closed' ? 'card-muted' : '',
        side: scoreChip(r),
        badges: [tag(t(`riskStatus.${r.status}`)), tasks.length ? null : tag(t('risks.noTask'), 'tag-warn')],
        details: [t(`treatment.${r.treatment}`), `P${r.likelihood} × I${r.impact}`, r.owner, tasks.length ? t('risks.tasks', { done, total: tasks.length }) : null],
        links: assetsN.length ? [t('list.linkedAssets', { list: assetsN.join(', ') })] : [],
        text: r.description,
        actions: cardActions('risks', r, [
          h('button', { type: 'button', class: 'btn btn-small btn-ghost', 'data-key': `task-${r.id}`, on: { click: () => openForm('tasks', { preset: { riskId: r.id } }) } },
            icon('plus'), h('span', { text: t('risks.addTask') })),
        ]),
      });
    },
  }, params);
}

// ---------------------------------------------------------------- Incidents
export function incidents(root, params) {
  listScreen(root, {
    collection: 'incidents', icon: 'incidents',
    canAdd: () => true,
    searchFields: ['title', 'description', 'actions'],
    statusOptions: opts('incidentStatus', 'incidentStatus'),
    statusMatch: (r, v) => r.status === v,
    sort: (a, b) => b.occurredOn.localeCompare(a.occurredOn) || b.updatedAt.localeCompare(a.updatedAt),
    card: (x) => card(x, {
      title: x.title,
      cls: x.status === 'resolved' ? 'card-muted' : '',
      badges: [levelBadge(x.severity), tag(t(`incidentStatus.${x.status}`))],
      details: [formatDate(x.occurredOn)],
      links: [
        linkedNames(x.assetIds, 'assets').length ? t('list.linkedAssets', { list: linkedNames(x.assetIds, 'assets').join(', ') }) : null,
        linkedNames(x.riskIds, 'risks').length ? t('list.linkedRisks', { list: linkedNames(x.riskIds, 'risks').join(', ') }) : null,
      ],
      text: [x.description, x.actions].filter(Boolean).join('\n'),
      actions: cardActions('incidents', x),
    }),
  }, params);
}

// ---------------------------------------------------------------- Tasks
export function tasks(root, params) {
  const s = store.getState();
  const today = todayIso();
  const order = (x) => (x.status === 'done' ? 2 : isTaskOverdue(x, today) ? 0 : 1);
  listScreen(root, {
    collection: 'tasks', icon: 'tasks',
    canAdd: () => s.risks.length > 0,
    searchFields: ['title', 'owner', 'notes'],
    statusOptions: [...opts('taskStatus', 'taskStatus'), ['overdue', t('tasks.overdue')]],
    statusMatch: (r, v) => (v === 'overdue' ? isTaskOverdue(r, today) : r.status === v),
    sort: (a, b) => order(a) - order(b) || (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || a.title.localeCompare(b.title),
    card: (x) => {
      const risk = s.risks.find((r) => r.id === x.riskId);
      const overdue = isTaskOverdue(x, today);
      const doneBtn = x.status !== 'done'
        ? h('button', { type: 'button', class: 'btn btn-small btn-ghost', 'aria-label': t('tasks.markDoneNamed', { name: x.title }), 'data-key': `done-${x.id}`, on: { click: () => markDone(x) } },
          icon('check'), h('span', { text: t('tasks.markDone') }))
        : null;
      return card(x, {
        title: x.title,
        cls: x.status === 'done' ? 'card-muted card-done' : '',
        side: risk ? scoreChip(risk) : null,
        badges: [tag(t(`taskStatus.${x.status}`), x.status === 'done' ? 'tag-ok' : ''), overdue ? tag(t('tasks.overdue'), 'tag-danger') : null],
        details: [x.dueDate ? t('tasks.due', { date: formatDate(x.dueDate) }) : null, x.owner],
        links: risk ? [t('tasks.forRisk', { name: risk.title })] : [],
        text: x.notes,
        actions: cardActions('tasks', x, doneBtn ? [doneBtn] : []),
      });
    },
  }, params);
}

async function markDone(task) {
  const res = await store.save('tasks', { ...task, status: 'done' }, task.id);
  toast(res.ok ? t('form.saved') : t('err.storage'));
}

// ---------------------------------------------------------------- Report
// One report model feeds both the screen/print view and the Markdown export.
// Cells are { text } or { level } (level rendered as a badge on screen, as a word in Markdown).
export function reportModel(now = new Date()) {
  const s = store.getState();
  const sum = summarize(s, todayIso(now));
  const riskName = (id) => nameOf(s.risks.find((r) => r.id === id));
  const lvl = (level) => ({ level });
  const tx = (v) => ({ text: v === undefined || v === null || v === '' ? '—' : String(v) });
  const levels = ['critical', 'high', 'medium', 'low'].map((l) => `${t(`level.${l}`)} ${sum.risks.byLevel[l]}`).join(' · ');
  return {
    sum,
    total: s.assets.length + s.risks.length + s.incidents.length + s.tasks.length,
    summary: [
      [t('dash.assets'), sum.assets.total, t('dash.assetsCritical', { n: sum.assets.critical })],
      [t('dash.risks'), sum.risks.active, levels],
      [t('dash.incidents'), sum.incidents.open, t('dash.incidentsSevere', { n: sum.incidents.openHighOrCritical })],
      [t('dash.tasks'), sum.tasks.open, t('dash.tasksOverdue', { n: sum.tasks.overdue })],
      [t('dash.completion'), sum.tasks.completion === null ? '—' : `${sum.tasks.completion} %`,
        sum.tasks.completion === null ? t('dash.completionNone') : t('dash.completionValue', { n: sum.tasks.done, total: sum.tasks.total, pct: sum.tasks.completion })],
    ],
    sections: [
      [t('report.topRisks'), [t('report.colScore'), t('report.colLevel'), t('report.colItem'), t('report.colStatus'), t('report.colOwner')],
        s.risks.filter((r) => r.status !== 'closed')
          .sort((a, b) => riskScore(b.likelihood, b.impact) - riskScore(a.likelihood, a.impact))
          .map((r) => { const sc = riskScore(r.likelihood, r.impact); return [tx(sc), lvl(riskLevel(sc)), tx(r.title), tx(t(`riskStatus.${r.status}`)), tx(r.owner)]; })],
      [t('report.openIncidents'), [t('report.colDate'), t('f.severity'), t('report.colItem'), t('report.colStatus')],
        s.incidents.filter((i) => i.status !== 'resolved').sort((a, b) => b.occurredOn.localeCompare(a.occurredOn))
          .map((x) => [tx(formatDate(x.occurredOn)), lvl(x.severity), tx(x.title), tx(t(`incidentStatus.${x.status}`))])],
      [t('report.openTasks'), [t('f.dueDate'), t('report.colItem'), t('report.colRisk'), t('report.colStatus'), t('report.colOwner')],
        s.tasks.filter((x) => x.status !== 'done').sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
          .map((x) => [tx(x.dueDate && formatDate(x.dueDate)), tx(x.title), tx(riskName(x.riskId)), tx(t(`taskStatus.${x.status}`)), tx(x.owner)])],
      [t('report.assetsList'), [t('f.criticality'), t('report.colItem'), t('f.type'), t('report.colOwner')],
        [...s.assets].sort((a, b) => CRIT_ORDER[a.criticality] - CRIT_ORDER[b.criticality] || a.name.localeCompare(b.name))
          .map((a) => [lvl(a.criticality), tx(a.name), tx(t(`assetType.${a.type}`)), tx(a.owner)])],
    ],
  };
}

export function report(root) {
  const now = new Date();
  const m = reportModel(now);
  root.append(pageHeader(t('report.title'), {
    intro: t('report.generated', { date: formatDate(now.toISOString()) }),
    actions: m.total ? [
      button(t('report.print'), { iconName: 'print', cls: 'btn btn-primary', onClick: () => window.print() }),
      button(t('report.download'), { iconName: 'download', cls: 'btn btn-ghost', onClick: () => download(`sentinel-report-${todayIso(now)}.md`, reportMarkdown(m, now), 'text/markdown;charset=utf-8') }),
    ] : [],
  }));
  if (!m.total) {
    root.append(emptyState({ iconName: 'report', title: t('report.title'), body: t('report.empty'), actions: [linkButton(t('assets.add'), '#/assets', { cls: 'btn btn-primary', iconName: 'arrow' })] }));
    return;
  }
  if (m.sum.sampleCount) root.append(h('p', { class: 'banner banner-sample', text: t('report.sampleWarning') }));
  root.append(h('section', { class: 'report-section' }, h('h2', { text: t('report.summary') }),
    h('dl', { class: 'summary-list' }, m.summary.map(([label, value, sub]) => h('div', { class: 'sum-item' },
      h('dt', { text: label }), h('dd', {}, h('span', { class: 'sum-value num', text: String(value) }), h('span', { class: 'sum-sub', text: sub })))))));
  for (const [title, cols, rows] of m.sections) {
    root.append(h('section', { class: 'report-section' }, h('h2', { text: title }), rows.length
      ? h('div', { class: 'table-wrap' }, h('table', { class: 'data-table' },
        h('caption', { class: 'sr-only', text: title }),
        h('thead', {}, h('tr', {}, cols.map((c) => h('th', { scope: 'col', text: c })))),
        h('tbody', {}, rows.map((cells) => h('tr', {}, cells.map((c, i) => h('td', { 'data-label': cols[i] }, c.level ? levelBadge(c.level) : c.text)))))))
      : h('p', { class: 'muted', text: t('report.none') })));
  }
}

// Markdown export: plain-text file; cells escaped so user text cannot break the table layout.
// HTML is entity-encoded and Markdown syntax backslash-escaped, so a renderer shows the text as typed.
export function mdCell(v) {
  return String(v ?? '').replace(/[\r\n]+/g, ' ').trim()
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/[\\`*_[\]()#|!~]/g, '\\$&') || '—';
}

export function reportMarkdown(m, now) {
  const row = (cells) => `| ${cells.map(mdCell).join(' | ')} |`;
  const L = [`# ${t('report.title')} — SENTINEL`, '', t('report.generated', { date: formatDate(now.toISOString()) }), ''];
  if (m.sum.sampleCount) L.push(`> ${t('report.sampleWarning')}`, '');
  L.push(`## ${t('report.summary')}`, '', ...m.summary.map(([label, value, sub]) => `- ${label}: ${value} (${sub})`), '');
  for (const [title, cols, rows] of m.sections) {
    L.push(`## ${title}`, '');
    if (rows.length) L.push(row(cols), `|${cols.map(() => ' --- ').join('|')}|`, ...rows.map((cells) => row(cells.map((c) => (c.level ? t(`level.${c.level}`) : c.text)))));
    else L.push(t('report.none'));
    L.push('');
  }
  return L.join('\n');
}

// ---------------------------------------------------------------- Not found
export function notFound(root) {
  root.append(pageHeader(t('notfound.title')), linkButton(t('notfound.back'), '#/', { cls: 'btn btn-primary', iconName: 'arrow' }));
}
