import test from 'node:test';
import assert from 'node:assert/strict';
import { planRemoval, applyOps, findBrokenLinks } from '../../js/integrity.js';
import { buildSample } from '../../js/sample.js';
import { DICT, detectLang, setLang, t } from '../../js/i18n.js';
import { ENUMS } from '../../js/model.js';

const data = buildSample(new Date('2026-11-28T10:00:00Z'));

test('deleting a risk deletes its tasks and unlinks incidents', () => {
  const risk = data.risks[0];
  const linkedTasks = data.tasks.filter((x) => x.riskId === risk.id).length;
  const { ops, impact } = planRemoval(data, 'risks', [risk.id]);
  assert.equal(impact.tasksDeleted, linkedTasks);
  assert.equal(impact.incidentsUnlinked, 1);
  const next = applyOps(data, ops);
  assert.equal(next.risks.length, data.risks.length - 1);
  assert.deepEqual(findBrokenLinks(next), []);
  assert.equal(data.risks.length, 4, 'original untouched');
});

test('deleting an asset unlinks risks and incidents but keeps them', () => {
  const asset = data.assets[3];
  const { ops, impact } = planRemoval(data, 'assets', [asset.id]);
  const next = applyOps(data, ops);
  assert.equal(next.risks.length, data.risks.length);
  assert.equal(next.incidents.length, data.incidents.length);
  assert.ok(impact.risksUnlinked >= 1);
  assert.deepEqual(findBrokenLinks(next), []);
});

test('deleting every record of every kind never leaves dangling links', () => {
  let d = data;
  for (const c of ['assets', 'risks', 'incidents', 'tasks']) {
    for (const r of [...d[c]]) d = applyOps(d, planRemoval(d, c, [r.id]).ops);
    assert.deepEqual(findBrokenLinks(d), []);
  }
  assert.equal(d.tasks.length + d.risks.length + d.assets.length + d.incidents.length, 0);
});

test('FR and EN dictionaries have identical keys and no empty values', () => {
  const en = Object.keys(DICT.en).sort();
  const fr = Object.keys(DICT.fr).sort();
  assert.deepEqual(fr, en);
  for (const l of ['en', 'fr']) for (const [k, v] of Object.entries(DICT[l])) assert.ok(v.trim().length > 0, `${l}:${k}`);
});

test('every enum value has a label in both languages', () => {
  const map = { assetType: 'assetType', criticality: 'level', severity: 'level', riskStatus: 'riskStatus', treatment: 'treatment', incidentStatus: 'incidentStatus', taskStatus: 'taskStatus' };
  for (const [e, prefix] of Object.entries(map)) for (const v of ENUMS[e]) for (const l of ['en', 'fr']) assert.ok(DICT[l][`${prefix}.${v}`], `${l} ${prefix}.${v}`);
});

test('language detection and interpolation', () => {
  assert.equal(detectLang(undefined, ['fr-CA', 'en']), 'fr');
  assert.equal(detectLang(undefined, ['de-DE']), 'en');
  assert.equal(detectLang('en', ['fr-FR']), 'en');
  assert.equal(detectLang('xx', []), 'en');
  setLang('fr');
  assert.equal(t('risks.score', { score: 12 }), 'Score 12 / 25');
  assert.equal(t('missing.key'), 'missing.key');
  assert.equal(t('dash.completionValue', { n: 1, total: 5, pct: 20 }), '1 tâche terminée sur 5 (20 %)');
  assert.equal(t('dash.completionValue', { n: 0, total: 5, pct: 0 }), '0 tâche terminée sur 5 (0 %)');
  assert.equal(t('dash.completionValue', { n: 2, total: 5, pct: 40 }), '2 tâches terminées sur 5 (40 %)');
  setLang('en');
});
