const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, dbDump, fillAsset, fillRisk, pickScale } = require('./helpers.cjs');

test('CRUD persists across reload, with confirmation on delete', async () => {
  const { page, errors, close, url } = await setup();
  try {
    await page.goto(`${url}#/assets`);
    await fillAsset(page, { name: 'Office NAS', criticality: 'critical', notes: 'Holds invoices' });
    await page.getByRole('heading', { name: 'Office NAS' }).waitFor();
    await page.reload();
    await page.getByRole('heading', { name: 'Office NAS' }).waitFor();

    // Edit
    await page.getByRole('button', { name: 'Edit Office NAS' }).click();
    const dlg = page.locator('#form-dialog');
    await dlg.getByLabel(/^Name/).fill('Office NAS (2-bay)');
    await dlg.getByRole('button', { name: 'Save' }).click();
    await page.getByRole('heading', { name: 'Office NAS (2-bay)' }).waitFor();
    await page.reload();
    await page.getByRole('heading', { name: 'Office NAS (2-bay)' }).waitFor();
    let db = await dbDump(page);
    assert.equal(db.assets.length, 1);
    assert.equal(db.assets[0].criticality, 'critical');

    // Delete — cancel keeps the record
    await page.getByRole('button', { name: 'Delete Office NAS (2-bay)' }).click();
    const confirm = page.locator('#confirm-dialog');
    await confirm.getByRole('heading', { name: 'Delete this record?' }).waitFor();
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Cancel', 'safe default focus');
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    assert.equal((await dbDump(page)).assets.length, 1);
    // Escape also cancels
    await page.getByRole('button', { name: 'Delete Office NAS (2-bay)' }).click();
    await page.keyboard.press('Escape');
    assert.equal((await dbDump(page)).assets.length, 1);
    // Confirm deletes
    await page.getByRole('button', { name: 'Delete Office NAS (2-bay)' }).click();
    await confirm.getByRole('button', { name: 'Delete permanently' }).click();
    await page.getByRole('heading', { name: 'No asset yet' }).waitFor();
    await page.reload();
    await page.getByRole('heading', { name: 'No asset yet' }).waitFor();
    assert.equal((await dbDump(page)).assets.length, 0);
    assert.deepEqual(errors, []);
  } finally { await close(); }
});

test('invalid input is rejected inline and nothing is stored', async () => {
  const { page, close, url } = await setup();
  try {
    await page.goto(`${url}#/risks`);
    await page.getByRole('button', { name: 'Add risk' }).first().click();
    const dlg = page.locator('#form-dialog');
    // No error while typing / before leaving the field
    await dlg.getByLabel(/^Title/).focus();
    assert.equal(await dlg.locator('.field-error:not([hidden])').count(), 0);
    await dlg.getByRole('button', { name: 'Save' }).click();
    await dlg.getByText('Please correct the highlighted fields.').waitFor();
    assert.equal(await dlg.getByLabel(/^Title/).getAttribute('aria-invalid'), 'true');
    assert.ok(await dlg.getByText('This field is required.').isVisible());
    assert.equal(await dlg.getByText('Choose a value from 1 to 5.').count(), 2);
    assert.equal(await page.evaluate(() => document.activeElement.name), 'title', 'focus on first invalid field');
    // Credential-looking text refused
    await dlg.getByLabel(/^Title/).fill('Router password: Sup3rS3cret!');
    await pickScale(dlg, 'Likelihood', 2);
    await pickScale(dlg, 'Impact', 2);
    await dlg.getByRole('button', { name: 'Save' }).click();
    await dlg.getByText(/looks like a password or key/).waitFor();
    assert.equal((await dbDump(page)).risks.length, 0);
    // Too long is bounded by maxlength and validator
    assert.equal(await dlg.getByLabel(/^Title/).getAttribute('maxlength'), '120');
    // Fixing the value clears the error and saves
    await dlg.getByLabel(/^Title/).fill('Weak router admin password');
    await dlg.getByRole('button', { name: 'Save' }).click();
    await dlg.waitFor({ state: 'hidden' });
    assert.equal((await dbDump(page)).risks.length, 1);
  } finally { await close(); }
});

test('malicious text is rendered inert everywhere', async () => {
  const { page, close, url, errors } = await setup();
  const payload = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>';
  try {
    await page.goto(`${url}#/assets`);
    await fillAsset(page, { name: payload, notes: '"><svg onload=window.__xss=3>' });
    await page.getByRole('heading', { name: payload }).waitFor();
    await fillRisk(page, { title: `${payload} risk`, l: 3, i: 3, assets: [payload] });
    for (const r of ['', 'assets', 'risks', 'report']) {
      await page.goto(`${url}#/${r}`);
      await page.waitForSelector('#page-title');
      assert.equal(await page.evaluate(() => window.__xss), undefined, `route ${r}`);
      assert.equal(await page.locator('#view img, #view script, #view svg[onload]').count(), 0, `route ${r}`);
    }
    await page.goto(`${url}#/report`);
    await page.getByText(payload, { exact: true }).first().waitFor();
    assert.deepEqual(errors, []);
  } finally { await close(); }
});

test('risk score boundaries shown in the form and on cards', async () => {
  const { page, close, url } = await setup();
  try {
    await page.goto(`${url}#/risks`);
    const cases = [[1, 1, '1', 'Low'], [1, 4, '4', 'Low'], [1, 5, '5', 'Medium'], [3, 3, '9', 'Medium'], [2, 5, '10', 'High'], [3, 5, '15', 'Critical'], [5, 5, '25', 'Critical']];
    for (const [l, i, score, level] of cases) {
      await page.getByRole('button', { name: 'Add risk' }).first().click();
      const dlg = page.locator('#form-dialog');
      await dlg.getByLabel(/^Title/).fill(`R ${l}x${i}`);
      await pickScale(dlg, 'Likelihood', l);
      await pickScale(dlg, 'Impact', i);
      assert.equal((await dlg.locator('.score-preview').textContent()).trim(), `Score: ${score} / 25 — ${level}`);
      await dlg.getByRole('button', { name: 'Save' }).click();
      await dlg.waitFor({ state: 'hidden' });
      const card = page.locator('article', { has: page.getByRole('heading', { name: `R ${l}x${i}` }) });
      assert.equal(await card.locator('.score-num').textContent(), score);
      assert.equal(await card.locator('.score-lvl').textContent(), level);
    }
    // Highest score listed first
    const first = await page.locator('.cards .card-title').first().textContent();
    assert.equal(first, 'R 5x5');
  } finally { await close(); }
});

test('remediation task can be marked done and dashboard counts update', async () => {
  const { page, close, url } = await setup();
  try {
    await page.goto(`${url}#/`);
    await page.getByRole('button', { name: 'Explore with sample data' }).click();
    await page.getByText(/Sample data is loaded \(15 records\)/).waitFor();
    const open = Number(await page.locator('.kpi', { hasText: 'Open tasks' }).locator('.kpi-value').textContent());
    await page.goto(`${url}#/tasks`);
    const done = page.getByRole('button', { name: /^Mark “Turn on full-disk encryption” as done$/ });
    await done.click();
    await done.waitFor({ state: 'detached' }); // written and re-rendered
    await page.goto(`${url}#/`);
    const after = Number(await page.locator('.kpi', { hasText: 'Open tasks' }).locator('.kpi-value').textContent());
    assert.equal(after, open - 1);
    // Remove sample data → empty state again, nothing fabricated
    await page.getByRole('button', { name: 'Remove sample data' }).click();
    await page.locator('#confirm-dialog').getByRole('button', { name: 'Remove sample data' }).click();
    await page.getByRole('heading', { name: 'Start your security register' }).waitFor();
    const db = await dbDump(page);
    assert.equal(db.assets.length + db.risks.length + db.incidents.length + db.tasks.length, 0);
  } finally { await close(); }
});
