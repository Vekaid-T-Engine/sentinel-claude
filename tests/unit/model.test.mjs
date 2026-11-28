import test from 'node:test';
import assert from 'node:assert/strict';
import {
  riskScore, riskLevel, validators, looksLikeSecret, isIsoDate, cleanText, summarize, LIMITS,
} from '../../js/model.js';

test('risk score = likelihood × impact for every valid pair', () => {
  for (let l = 1; l <= 5; l += 1) for (let i = 1; i <= 5; i += 1) assert.equal(riskScore(l, i), l * i);
});

test('risk score rejects out-of-range and non-integer inputs', () => {
  for (const [l, i] of [[0, 1], [1, 0], [6, 1], [1, 6], [-1, 3], [2.5, 2], ['3', 3], [null, 1], [NaN, 2]]) {
    assert.throws(() => riskScore(l, i), RangeError, `${l}×${i}`);
  }
});

test('risk level band boundaries', () => {
  const expect = { 1: 'low', 4: 'low', 5: 'medium', 9: 'medium', 10: 'high', 12: 'high', 14: 'high', 15: 'critical', 16: 'critical', 25: 'critical' };
  for (const [s, lvl] of Object.entries(expect)) assert.equal(riskLevel(Number(s)), lvl, `score ${s}`);
  assert.throws(() => riskLevel(0), RangeError);
  assert.throws(() => riskLevel(26), RangeError);
});

test('asset validation: required, length, enum, whitelist', () => {
  assert.equal(validators.assets({ name: '' }).errors.name, 'required');
  assert.equal(validators.assets({ name: '   ' }).errors.name, 'required');
  assert.equal(validators.assets({ name: 'x'.repeat(LIMITS.title + 1) }).errors.name, 'tooLong');
  assert.equal(validators.assets({ name: 'A', type: 'spaceship' }).errors.type, 'invalidChoice');
  const ok = validators.assets({ name: '  Laptop ', isAdmin: true, __proto__: { polluted: 1 }, id: 'forged' });
  assert.equal(ok.ok, true);
  assert.equal(ok.value.name, 'Laptop');
  assert.deepEqual(Object.keys(ok.value).sort(), ['criticality', 'name', 'notes', 'owner', 'type']);
  assert.equal({}.polluted, undefined);
});

test('risk validation: scale 1..5 integers only', () => {
  const base = { title: 'R' };
  for (const bad of [0, 6, 2.5, '', 'abc', null, undefined, '1e1']) {
    assert.equal(validators.risks({ ...base, likelihood: bad, impact: 3 }).errors.likelihood, 'invalidRange', String(bad));
  }
  const r = validators.risks({ ...base, likelihood: '5', impact: 1 });
  assert.equal(r.ok, true);
  assert.equal(r.value.likelihood, 5);
});

test('referential checks for links', () => {
  const a = crypto.randomUUID();
  const ctx = { assetIds: new Set([a]), riskIds: new Set() };
  assert.equal(validators.risks({ title: 'x', likelihood: 1, impact: 1, assetIds: [a, a] }, ctx).value.assetIds.length, 1);
  assert.equal(validators.risks({ title: 'x', likelihood: 1, impact: 1, assetIds: [crypto.randomUUID()] }, ctx).errors.assetIds, 'invalidRef');
  assert.equal(validators.risks({ title: 'x', likelihood: 1, impact: 1, assetIds: 'nope' }, ctx).errors.assetIds, 'invalidType');
  assert.equal(validators.tasks({ title: 't' }, ctx).errors.riskId, 'required');
  assert.equal(validators.tasks({ title: 't', riskId: crypto.randomUUID() }, ctx).errors.riskId, 'invalidRef');
});

test('incident date validation', () => {
  assert.equal(isIsoDate('2026-02-29'), false);
  assert.equal(isIsoDate('2028-02-29'), true);
  assert.equal(isIsoDate('2026-13-01'), false);
  assert.equal(isIsoDate('26-01-01'), false);
  assert.equal(validators.incidents({ title: 'i' }).errors.occurredOn, 'required');
  assert.equal(validators.incidents({ title: 'i', occurredOn: '2026-04-31' }).errors.occurredOn, 'invalidDate');
  assert.equal(validators.incidents({ title: 'i', occurredOn: '2026-04-30' }).ok, true);
});

test('credential-like text is refused', () => {
  for (const s of ['password: hunter22', 'mot de passe = Azerty123', 'AKIAABCDEFGHIJKLMNOP', 'ghp_' + 'a'.repeat(36), '-----BEGIN RSA PRIVATE KEY-----', 'api_key=abcd1234efgh']) {
    assert.equal(looksLikeSecret(s), true, s);
    assert.equal(validators.assets({ name: 'x', notes: s }).errors.notes, 'secret', s);
  }
  for (const s of ['Reset password policy', 'Rotate API keys quarterly', 'Token bucket rate limiting', 'Mot de passe oublié : procédure']) {
    assert.equal(looksLikeSecret(s), false, s);
  }
});

test('control characters are stripped, markup is kept as inert text', () => {
  assert.equal(cleanText('a\u0000b\u202Ec\u2066d'), 'abcd');
  assert.equal(cleanText('line1\r\nline2', true), 'line1\nline2');
  assert.equal(cleanText('line1\nline2'), 'line1line2');
  const xss = '<img src=x onerror=alert(1)>';
  assert.equal(validators.assets({ name: xss }).value.name, xss);
  assert.equal(cleanText(42), null);
  assert.equal(validators.assets({ name: 42 }).errors.name, 'invalidType');
});

test('summary is derived from data and never fabricates progress', () => {
  const empty = summarize({ assets: [], risks: [], incidents: [], tasks: [] }, '2026-11-28');
  assert.equal(empty.tasks.completion, null);
  assert.equal(empty.assets.total, 0);
  const r1 = { id: 'r1', likelihood: 5, impact: 5, status: 'open' };
  const r2 = { id: 'r2', likelihood: 1, impact: 2, status: 'closed' };
  const r3 = { id: 'r3', likelihood: 2, impact: 5, status: 'mitigating' };
  const s = summarize({
    assets: [{ criticality: 'critical' }, { criticality: 'low', sample: true }],
    risks: [r1, r2, r3],
    incidents: [{ status: 'open', severity: 'high' }, { status: 'resolved', severity: 'critical' }],
    tasks: [
      { riskId: 'r1', status: 'done', dueDate: '2026-01-01' },
      { riskId: 'r1', status: 'todo', dueDate: '2026-11-27' },
      { riskId: 'r1', status: 'todo', dueDate: '2026-11-28' },
      { riskId: 'r1', status: 'todo', dueDate: '' },
    ],
  }, '2026-11-28');
  assert.equal(s.risks.active, 2);
  assert.deepEqual(s.risks.byLevel, { low: 0, medium: 0, high: 1, critical: 1 });
  assert.equal(s.risks.heat[4][4], 1);
  assert.equal(s.risks.heat[1][4], 1);
  assert.equal(s.risks.untreated, 1);
  assert.equal(s.incidents.open, 1);
  assert.equal(s.incidents.openHighOrCritical, 1);
  assert.equal(s.tasks.overdue, 1);
  assert.equal(s.tasks.completion, 25);
  assert.equal(s.assets.critical, 1);
  assert.equal(s.sampleCount, 1);
});

test('regexes flagged by eslint-plugin-security run in linear time on adversarial input', async () => {
  const { isIsoTimestamp } = await import('../../js/model.js');
  const long = '2026-01-01T00:00:00' + '.0'.repeat(50000) + 'x';
  let t0 = performance.now();
  assert.equal(isIsoTimestamp(long), false);
  assert.ok(performance.now() - t0 < 50, 'ISO timestamp regex');
  t0 = performance.now();
  assert.equal(looksLikeSecret('password' + ' '.repeat(50000) + ':'), false);
  assert.equal(looksLikeSecret('a'.repeat(100000)), false);
  assert.ok(performance.now() - t0 < 200, 'secret patterns');
  const safeHrefRe = /^[\w./-]+(\?[\w=&.-]*)?$/; // same pattern as js/dom.js safeHref
  t0 = performance.now();
  assert.equal(safeHrefRe.test('a'.repeat(50000) + '?' + '='.repeat(50000) + '<'), false);
  assert.ok(performance.now() - t0 < 50, 'safeHref regex');
});
