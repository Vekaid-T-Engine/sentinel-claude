import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBackup, parseBackup, MAX_BACKUP_BYTES } from '../../js/backup.js';
import { buildSample } from '../../js/sample.js';
import { findBrokenLinks } from '../../js/integrity.js';

const sample = buildSample(new Date('2026-11-28T10:00:00Z'), 'en');

test('backup round-trip preserves every record exactly', () => {
  const text = JSON.stringify(buildBackup(sample, new Date('2026-11-28T10:00:00Z')));
  const res = parseBackup(text);
  assert.equal(res.ok, true, JSON.stringify(res));
  for (const c of ['assets', 'risks', 'incidents', 'tasks']) {
    assert.deepEqual(res.data[c], sample[c], c);
  }
  assert.deepEqual(findBrokenLinks(res.data), []);
});

test('sample data is valid, linked, and flagged', () => {
  for (const c of ['assets', 'risks', 'incidents', 'tasks']) {
    assert.ok(sample[c].length > 0);
    assert.ok(sample[c].every((r) => r.sample === true));
  }
  assert.deepEqual(findBrokenLinks(sample), []);
  const fr = buildSample(new Date(), 'fr');
  assert.notEqual(fr.assets[0].name, sample.assets[0].name);
});

function variant(mutate) {
  const b = JSON.parse(JSON.stringify(buildBackup(sample)));
  mutate(b);
  return JSON.stringify(b);
}

const cases = {
  invalidJson: '{"app":"sentinel",',
  invalidShape: '[]',
  wrongApp: variant((b) => { b.app = 'other'; }),
  newerVersion: variant((b) => { b.schemaVersion = 99; }),
  invalidVersion: variant((b) => { b.schemaVersion = '1'; }),
  unexpectedField: variant((b) => { b.data.assets[0].isAdmin = true; }),
  'unexpectedField(top)': variant((b) => { b.extra = 1; }),
  'unexpectedField(proto)': variant((b) => { b.data.assets[0] = JSON.parse(`{"__proto__":{"x":1},${JSON.stringify(b.data.assets[0]).slice(1)}`); }),
  duplicateId: variant((b) => { b.data.assets[1].id = b.data.assets[0].id; }),
  brokenLink: variant((b) => { b.data.tasks[0].riskId = crypto.randomUUID(); }),
  'brokenLink(asset)': variant((b) => { b.data.risks[0].assetIds = [crypto.randomUUID()]; }),
  invalidRecord: variant((b) => { b.data.risks[0].likelihood = 6; }),
  'invalidRecord(id)': variant((b) => { b.data.risks[0].id = '../../etc'; }),
  'invalidRecord(secret)': variant((b) => { b.data.assets[0].notes = 'password: hunter22'; }),
  'invalidShape(missing)': variant((b) => { delete b.data.tasks; }),
  'invalidRecord(date)': variant((b) => { b.data.incidents[0].occurredOn = '2026-02-30'; }),
};

for (const [name, text] of Object.entries(cases)) {
  test(`invalid backup rejected: ${name}`, () => {
    const res = parseBackup(text);
    assert.equal(res.ok, false);
    assert.equal(res.code, name.replace(/\(.*\)/, ''));
  });
}

test('oversized backup rejected before parsing', () => {
  const res = parseBackup(' '.repeat(MAX_BACKUP_BYTES + 1));
  assert.equal(res.code, 'tooLarge');
});

test('records are reconstructed (no foreign prototype or extra keys)', () => {
  const res = parseBackup(JSON.stringify(buildBackup(sample)));
  for (const r of res.data.assets) assert.equal(Object.getPrototypeOf(r), Object.prototype);
});
