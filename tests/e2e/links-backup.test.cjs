const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { setup, dbDump, fillAsset, fillRisk } = require('./helpers.cjs');

function brokenLinks(d) {
  const a = new Set(d.assets.map((x) => x.id));
  const r = new Set(d.risks.map((x) => x.id));
  const out = [];
  d.risks.forEach((x) => x.assetIds.forEach((id) => !a.has(id) && out.push(id)));
  d.incidents.forEach((x) => { x.assetIds.forEach((id) => !a.has(id) && out.push(id)); x.riskIds.forEach((id) => !r.has(id) && out.push(id)); });
  d.tasks.forEach((x) => !r.has(x.riskId) && out.push(x.riskId));
  return out;
}

test('linked records stay consistent through edits and deletions', async () => {
  const { page, close, url, errors } = await setup();
  try {
    await page.goto(`${url}#/tasks`);
    // Tasks require a risk: the empty state guides to the risk register instead of a dead-end form.
    await page.getByRole('link', { name: 'Create a risk first' }).waitFor();
    await page.goto(`${url}#/assets`);
    await fillAsset(page, { name: 'Laptop A' });
    await page.getByRole('heading', { name: 'Laptop A' }).waitFor();
    await fillRisk(page, { title: 'Theft of laptop', l: 2, i: 4, assets: ['Laptop A'] });
    // Add task from the risk card (risk preselected)
    await page.getByRole('button', { name: 'Add task' }).click();
    const dlg = page.locator('#form-dialog');
    assert.equal(await dlg.getByLabel(/^Risk addressed/).locator('option:checked').textContent(), 'Theft of laptop');
    await dlg.getByLabel(/^Title/).fill('Enable disk encryption');
    await dlg.getByLabel(/^Due date/).fill('2026-12-15');
    await dlg.getByRole('button', { name: 'Save' }).click();
    await dlg.waitFor({ state: 'hidden' });
    // Incident linked to both
    await page.goto(`${url}#/incidents`);
    await page.getByRole('button', { name: 'Log incident' }).first().click();
    await dlg.getByLabel(/^Title/).fill('Laptop left in taxi');
    await dlg.getByLabel('Laptop A', { exact: true }).check();
    await dlg.getByLabel('Theft of laptop', { exact: true }).check();
    await dlg.getByRole('button', { name: 'Save' }).click();
    await dlg.waitFor({ state: 'hidden' });
    let db = await dbDump(page);
    assert.equal(db.tasks[0].riskId, db.risks[0].id);
    assert.deepEqual(db.incidents[0].assetIds, [db.assets[0].id]);

    // Renaming a risk is reflected in linked task labels
    await page.goto(`${url}#/risks`);
    await page.getByRole('button', { name: 'Edit Theft of laptop' }).click();
    await dlg.getByLabel(/^Title/).fill('Laptop theft');
    await dlg.getByRole('button', { name: 'Save' }).click();
    await page.goto(`${url}#/tasks`);
    await page.getByText('Risk: Laptop theft').waitFor();

    // Deleting the asset unlinks it, keeps risk + incident
    await page.goto(`${url}#/assets`);
    await page.getByRole('button', { name: 'Delete Laptop A' }).click();
    const confirm = page.locator('#confirm-dialog');
    await confirm.getByText('1 risk will be unlinked from this asset.').waitFor();
    await confirm.getByText('1 incident will be unlinked.').waitFor();
    await confirm.getByRole('button', { name: 'Delete permanently' }).click();
    await page.locator('.toast').getByText('Deleted.', { exact: true }).first().waitFor();
    db = await dbDump(page);
    assert.equal(db.risks.length, 1);
    assert.deepEqual(db.risks[0].assetIds, []);
    assert.deepEqual(brokenLinks(db), []);

    // Deleting the risk deletes its task and unlinks the incident (warned beforehand)
    await page.goto(`${url}#/risks`);
    await page.getByRole('button', { name: 'Delete Laptop theft' }).click();
    await confirm.getByText('1 linked remediation task will also be deleted.').waitFor();
    await confirm.getByRole('button', { name: 'Delete permanently' }).click();
    // Atomicity: reloading immediately may interrupt the write, but never leaves a half-applied cascade.
    await page.reload();
    db = await dbDump(page);
    assert.deepEqual(brokenLinks(db), []);
    assert.equal(db.risks.length, db.tasks.length, 'risk and its task deleted together or not at all');
    if (db.risks.length) {
      await page.goto(`${url}#/risks`);
      await page.getByRole('button', { name: 'Delete Laptop theft' }).click();
      await confirm.getByRole('button', { name: 'Delete permanently' }).click();
      await page.locator('.toast').getByText('Deleted.', { exact: true }).first().waitFor();
    }
    await page.reload();
    db = await dbDump(page);
    assert.equal(db.tasks.length, 0);
    assert.equal(db.incidents.length, 1);
    assert.deepEqual(db.incidents[0].riskIds, []);
    assert.deepEqual(brokenLinks(db), []);
    assert.deepEqual(errors, []);
  } finally { await close(); }
});

test('backup round-trip and invalid backups leave data unchanged', async () => {
  const { page, close, url, errors } = await setup();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sentinel-'));
  try {
    await page.getByRole('button', { name: 'Explore with sample data' }).click();
    await page.getByText(/Sample data is loaded/).waitFor();
    const before = await dbDump(page);
    await page.goto(`${url}#/data`);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup' }).click()]);
    assert.match(dl.suggestedFilename(), /^sentinel-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const file = path.join(tmp, 'backup.json');
    await dl.saveAs(file);
    const json = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(json.app, 'sentinel');
    assert.equal(json.schemaVersion, 1);
    assert.equal(json.data.assets.length, before.assets.length);

    const sortById = (d) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, [...v].sort((a, b) => a.id.localeCompare(b.id))]));
    const input = page.locator('input[type=file]');
    const status = page.locator('.restore-status');

    // Invalid files: each rejected with a reason, data identical afterwards
    const bad = {
      'garbage.json': '{not json',
      'other-app.json': JSON.stringify({ ...json, app: 'notes' }),
      'future.json': JSON.stringify({ ...json, schemaVersion: 2 }),
      'broken-link.json': JSON.stringify({ ...json, data: { ...json.data, tasks: [{ ...json.data.tasks[0], riskId: '00000000-0000-4000-8000-000000000000' }] } }),
      'extra-field.json': JSON.stringify({ ...json, data: { ...json.data, assets: [{ ...json.data.assets[0], role: 'admin' }] } }),
      'xss-out-of-range.json': JSON.stringify({ ...json, data: { ...json.data, risks: json.data.risks.map((r, i) => (i ? r : { ...r, likelihood: 9, title: '<img src=x onerror=alert(1)>' })) } }),
    };
    for (const [name, content] of Object.entries(bad)) {
      const p = path.join(tmp, name);
      fs.writeFileSync(p, content);
      await input.setInputFiles(p);
      await status.filter({ hasText: 'Backup rejected' }).waitFor();
      assert.match(await status.textContent(), /Your current data was not changed\./, name);
      assert.deepEqual(sortById(await dbDump(page)), sortById(before), name);
    }

    // Erase everything, then restore the valid backup
    await page.getByRole('button', { name: 'Erase everything' }).click();
    await page.locator('#confirm-dialog').getByRole('button', { name: 'Erase all data' }).click();
    await page.getByText('All data erased.').first().waitFor();
    assert.equal((await dbDump(page)).assets.length, 0);
    await input.setInputFiles(file);
    const confirm = page.locator('#confirm-dialog');
    await confirm.getByText(/contains 4 assets, 4 risks, 2 incidents and 5 tasks/).waitFor();
    await confirm.getByRole('button', { name: 'Replace data' }).click();
    await status.filter({ hasText: 'Backup restored.' }).waitFor();
    await page.reload();
    assert.deepEqual(sortById(await dbDump(page)), sortById(before));

    // Cancelling the confirmation also changes nothing
    const p2 = path.join(tmp, 'empty.json');
    fs.writeFileSync(p2, JSON.stringify({ ...json, data: { assets: [], risks: [], incidents: [], tasks: [] } }));
    await page.goto(`${url}#/data`);
    await input.setInputFiles(p2);
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    assert.deepEqual(sortById(await dbDump(page)), sortById(before));
    assert.deepEqual(errors, []);
  } finally {
    await close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
