// SENTINEL — Data & settings: backup/restore, sample data, erase, preferences, privacy, offline status.
import { h, icon, nextId, append } from '../dom.js';
import { t, formatDate, getLang } from '../i18n.js';
import { buildBackup, backupFileName, parseBackup, MAX_BACKUP_BYTES } from '../backup.js';
import * as store from '../store.js';
import { loadAll } from '../db.js';
import { readPrefs } from '../prefs.js';
import { pageHeader, button, toast, confirmDialog, download } from './components.js';

export const VERSION = '1.0.1';

// Restore outcome survives the re-render triggered by the store update (shown once).
let flash = null;

export function dataView(root, { onLang, onTheme }) {
  const s = store.getState();
  const total = s.assets.length + s.risks.length + s.incidents.length + s.tasks.length;
  const sampleN = [...s.assets, ...s.risks, ...s.incidents, ...s.tasks].filter((r) => r.sample).length;
  const prefs = readPrefs();
  root.append(pageHeader(t('data.title')));

  // Backup / restore
  const restoreStatus = h('p', { class: `restore-status${flash ? ` ${flash.cls}` : ''}`, role: 'alert', text: flash ? flash.text : '' });
  flash = null;
  const fileId = nextId('file');
  const file = h('input', { type: 'file', id: fileId, accept: 'application/json,.json', class: 'file-input' });
  file.addEventListener('change', async () => {
    const f = file.files && file.files[0];
    file.value = '';
    if (!f) return;
    restoreStatus.textContent = '';
    const reject = (code) => {
      restoreStatus.textContent = t('data.restoreFailed', { reason: t(`bk.${code}`) });
      restoreStatus.className = 'restore-status is-error';
    };
    if (f.size > MAX_BACKUP_BYTES) { reject('tooLarge'); return; }
    let text;
    try { text = await f.text(); } catch { reject('notText'); return; }
    const res = parseBackup(text);
    if (!res.ok) { reject(res.code); return; }
    const ok = await confirmDialog({
      title: t('data.restoreConfirmTitle'),
      lines: [t('data.restoreConfirmBody', { date: formatDate(res.exportedAt), ...res.counts })],
      confirmLabel: t('data.restoreConfirm'),
    });
    if (!ok) return;
    try {
      flash = { cls: 'is-ok', text: t('data.restored') };
      await store.restore(res.data);
      toast(t('data.restored'));
    } catch (e) {
      console.error(e);
      flash = null;
      restoreStatus.className = 'restore-status is-error';
      restoreStatus.textContent = t('err.storage');
    }
  });

  append(root, [
    section('privacy', t('data.privacy'), 'lock', h('p', { text: t('data.privacyBody') })),
    section('backup', t('data.backup'), 'download',
      h('p', { text: t('data.backupBody') }),
      h('div', { class: 'row' }, button(t('data.export'), {
        iconName: 'download', cls: 'btn btn-primary',
        onClick: async () => {
          // Export what is actually stored (another tab may have written since this screen was drawn).
          download(backupFileName(), JSON.stringify(buildBackup(await loadAll()), null, 2), 'application/json');
          toast(t('data.exported'));
        },
      }))),
    section('restore', t('data.restore'), 'upload',
      h('p', { text: t('data.restoreBody') }),
      h('div', { class: 'row' }, file, h('label', { for: fileId, class: 'btn btn-ghost file-label' }, icon('upload'), h('span', { text: t('data.chooseFile') }))),
      restoreStatus),
    section('sample', t('data.sample'), 'assets',
      h('p', { text: t('data.sampleBody') }),
      h('div', { class: 'row' }, sampleN
        ? button(t('dash.sampleRemove'), { cls: 'btn btn-ghost', onClick: async () => {
          const imp = store.sampleRemovalImpact();
          if (await confirmDialog({ title: t('data.sampleRemoveTitle'), lines: [t('data.sampleRemoveBody', { n: imp.removed, t: imp.tasksDeleted })], confirmLabel: t('dash.sampleRemove') })) {
            await store.clearSample();
            toast(t('data.sampleRemoved'));
          }
        } })
        : button(t('data.sampleLoad'), { cls: 'btn btn-ghost', onClick: async () => { await store.loadSample(getLang()); toast(t('data.sampleLoaded')); } }))),
    section('prefs', t('data.prefs'), 'overview',
      segmented('lang', t('data.language'), [['fr', 'Français'], ['en', 'English']], getLang(), onLang),
      segmented('theme', t('theme.label'), [['system', t('theme.system')], ['light', t('theme.light')], ['dark', t('theme.dark')]], prefs.theme, onTheme)),
    section('offline', t('data.offline'), 'check', h('p', { id: 'offline-status', text: offlineText() }), h('p', { class: 'muted num', text: t('data.version', { v: VERSION }) })),
    total ? section('erase', t('data.erase'), 'trash',
      h('p', { text: t('data.eraseBody') }),
      h('div', { class: 'row' }, button(t('data.erase'), { cls: 'btn btn-danger', iconName: 'trash', onClick: async () => {
        if (await confirmDialog({ title: t('data.eraseTitle'), lines: [t('data.eraseConfirmBody')], confirmLabel: t('data.eraseConfirm') })) {
          await store.eraseAll();
          toast(t('data.erased'));
        }
      } }))) : null,
  ]);
}

function offlineText() {
  if (!('serviceWorker' in navigator)) return t('data.offlineUnsupported');
  return navigator.serviceWorker.controller ? t('data.offlineReady') : t('data.offlinePending');
}

function section(id, title, iconName, ...content) {
  return h('section', { class: `panel settings-panel panel-${id}`, 'aria-labelledby': `sec-${id}` },
    h('h2', { id: `sec-${id}` }, icon(iconName), h('span', { text: title })), content);
}

function segmented(name, legend, options, value, onChange) {
  return h('fieldset', { class: 'segmented' },
    h('legend', { text: legend }),
    h('div', { class: 'seg-row' }, options.map(([v, label]) => {
      const id = nextId(name);
      const input = h('input', { type: 'radio', name: `pref-${name}`, id, value: v, checked: v === value });
      input.addEventListener('change', () => { if (input.checked) onChange(v); });
      return h('div', { class: 'seg-opt' }, input, h('label', { for: id, text: label }));
    })));
}
