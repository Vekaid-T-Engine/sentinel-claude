// Regression tests for the findings of the independent review (docs/EVIDENCE.md § Independent review).
const test = require('node:test');
const assert = require('node:assert/strict');
const { setup, dbDump } = require('./helpers.cjs');

function brokenLinks(d) {
  const a = new Set(d.assets.map((x) => x.id));
  const r = new Set(d.risks.map((x) => x.id));
  const out = [];
  d.risks.forEach((x) => x.assetIds.forEach((id) => !a.has(id) && out.push(id)));
  d.incidents.forEach((x) => { x.assetIds.forEach((id) => !a.has(id) && out.push(id)); x.riskIds.forEach((id) => !r.has(id) && out.push(id)); });
  d.tasks.forEach((x) => !r.has(x.riskId) && out.push(x.riskId));
  return out;
}

test('[R1/R2] two tabs: no lost records, no dangling links, no resurrection; other tab updates live', async () => {
  const { page: a, context, close, url, errors } = await setup();
  try {
    await a.getByRole('button', { name: 'Explore with sample data' }).click();
    await a.getByText(/Sample data is loaded/).waitFor();
    const b = await context.newPage();
    await b.goto(`${url}#/assets`);
    await b.waitForSelector('#page-title');

    // R1: A creates a user asset, B (possibly stale) removes sample data → user asset survives.
    await a.goto(`${url}#/assets`);
    await a.getByRole('button', { name: 'Add asset' }).click();
    await a.locator('#form-dialog').getByLabel(/^Name/).fill('USER ASSET from tab A');
    await a.locator('#form-dialog').getByRole('button', { name: 'Save' }).click();
    await a.getByRole('heading', { name: 'USER ASSET from tab A' }).waitFor();
    // Live update in B through BroadcastChannel (no reload)
    await b.getByRole('heading', { name: 'USER ASSET from tab A' }).waitFor();
    await b.evaluate(async () => (await import('/js/store.js')).clearSample());
    let db = await dbDump(a);
    assert.deepEqual(db.assets.map((x) => x.name), ['USER ASSET from tab A']);

    // R2: stale writes are validated against the database inside the transaction.
    await a.goto(`${url}#/`);
    await a.getByRole('button', { name: 'Explore with sample data' }).click().catch(() => {});
    await b.evaluate(async () => (await import('/js/store.js')).loadSample('en'));
    db = await dbDump(a);
    const risk = db.risks[0];
    const res = await b.evaluate(async (rid) => {
      const s = await import('/js/store.js');
      await s.remove('risks', rid); // deleted "in tab B"
      return null;
    }, risk.id);
    assert.equal(res, null);
    const add = await a.evaluate(async (rid) => (await import('/js/store.js')).save('tasks', { title: 'Task on deleted risk', riskId: rid }), risk.id);
    assert.equal(add.ok, false);
    assert.equal(add.errors.riskId, 'invalidRef');
    const edit = await a.evaluate(async (r) => (await import('/js/store.js')).save('risks', { ...r, title: 'Resurrected?' }, r.id), risk);
    assert.equal(edit.ok, false);
    assert.equal(edit.errors._form, 'notFound');
    db = await dbDump(a);
    assert.equal(db.risks.some((x) => x.id === risk.id), false, 'not resurrected');
    assert.deepEqual(brokenLinks(db), []);
    // Export of what is stored is always re-importable
    const roundTrip = await a.evaluate(async () => {
      const { buildBackup, parseBackup } = await import('/js/backup.js');
      const { loadAll } = await import('/js/db.js');
      return parseBackup(JSON.stringify(buildBackup(await loadAll()))).ok;
    });
    assert.equal(roundTrip, true);
    assert.deepEqual(errors, []);
  } finally { await close(); }
});

test('[R3] status filter: unknown URL value ignored; matrix cell resets a previous status filter', async () => {
  const { page, close, url } = await setup();
  try {
    await page.getByRole('button', { name: 'Explore with sample data' }).click();
    await page.getByText(/Sample data is loaded/).waitFor();
    await page.goto(`${url}#/risks?status=bogus`);
    await page.getByText('4 shown of 4').waitFor();
    assert.equal(await page.getByLabel('Status').inputValue(), '');
    await page.getByLabel('Status').selectOption('closed');
    await page.getByText('0 shown of 4').waitFor();
    await page.goto(`${url}#/`);
    await page.getByRole('link', { name: /Likelihood 4, impact 4: 1 risk$/ }).click();
    await page.getByText('1 shown of 4').waitFor();
    // "risks without a task" next step opens a filtered list
    await page.goto(`${url}#/risks?untreated=1`);
    await page.getByText('No remediation task', { exact: true }).first().waitFor();
  } finally { await close(); }
});

test('[R4] "Mark done" keeps keyboard focus on the same record', async () => {
  const { page, close, url } = await setup();
  try {
    await page.getByRole('button', { name: 'Explore with sample data' }).click();
    await page.getByText(/Sample data is loaded/).waitFor();
    await page.goto(`${url}#/tasks`);
    const btn = page.getByRole('button', { name: 'Mark “Set up weekly offline backup” as done' });
    await btn.focus();
    await page.keyboard.press('Enter');
    await btn.waitFor({ state: 'detached' });
    await page.waitForFunction(() => document.activeElement && document.activeElement.tagName !== 'BODY');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Edit Set up weekly offline backup');
  } finally { await close(); }
});

test('[R5/R6/R7] local-date file names, inert Markdown, 400 on malformed URL', async () => {
  const { page, close, url } = await setup({ timezoneId: 'Pacific/Kiritimati' }); // UTC+14: local date ≠ UTC date for most of the day
  try {
    const names = await page.evaluate(async () => {
      const { backupFileName } = await import('/js/backup.js');
      const { todayIso } = await import('/js/model.js');
      const now = new Date();
      return { file: backupFileName(now), local: todayIso(now) };
    });
    assert.equal(names.file, `sentinel-backup-${names.local}.json`);
    const md = await page.evaluate(async () => {
      const { mdCell } = await import('/js/ui/views.js');
      return [mdCell('<img src=x onerror=alert(1)>'), mdCell('[click](javascript:alert(1))'), mdCell('a | b\nc')];
    });
    assert.equal(md[0], '&lt;img src=x onerror=alert\\(1\\)&gt;');
    assert.equal(md[1], '\\[click\\]\\(javascript:alert\\(1\\)\\)');
    assert.equal(md[2], 'a \\| b c');
    assert.equal((await page.request.get(`${url}js/%E0`)).status(), 400);
  } finally { await close(); }
});

test('[R8] a save in another tab never wipes text being typed; it is applied on blur', async () => {
  const { page: a, context, close, url } = await setup();
  try {
    await a.getByRole('button', { name: 'Explore with sample data' }).click();
    await a.getByText(/Sample data is loaded/).waitFor();
    await a.goto(`${url}#/assets`);
    const b = await context.newPage();
    await b.goto(`${url}#/assets`);
    await b.waitForSelector('#page-title');
    const search = a.getByLabel('Search');
    await search.click();
    await a.keyboard.type('lap');
    await b.evaluate(async () => (await import('/js/store.js')).save('assets', { name: 'Remote asset' }));
    await a.waitForTimeout(300);
    await a.keyboard.type('top');
    assert.equal(await search.inputValue(), 'laptop');
    assert.deepEqual(await a.evaluate(() => [document.activeElement.selectionStart, document.activeElement.value.length]), [6, 6]);
    await a.getByText('1 shown of 4').waitFor(); // remote change not applied yet
    await a.keyboard.press('Tab'); // blur → pending change applied, filter kept
    await a.getByText('1 shown of 5').waitFor();
    await a.getByLabel('Search').fill('');
    await a.getByRole('heading', { name: 'Remote asset' }).waitFor();
  } finally { await close(); }
});

test('[R9] refuses to render inside a frame even when the host sends no anti-framing headers (GitHub Pages)', async () => {
  const { page, close, url } = await setup();
  try {
    // Reproduce GitHub Pages: strip CSP/X-Frame-Options headers from responses.
    await page.route('**/*', async (route) => {
      const res = await route.fetch();
      const headers = { ...res.headers() };
      delete headers['content-security-policy'];
      delete headers['x-frame-options'];
      await route.fulfill({ response: res, headers });
    });
    await page.goto('about:blank'); // attacker page with no CSP of its own
    await page.setContent(`<iframe id="f" src="${url}" width="400" height="600"></iframe>`);
    const frame = page.frameLocator('#f');
    await frame.getByText('SENTINEL cannot be displayed inside another site', { exact: false }).waitFor();
    assert.equal(await frame.locator('#view').count(), 0, 'app UI not rendered in a frame');
    assert.equal(await frame.locator('button').count(), 0, 'no clickable control in a frame');
  } finally { await close(); }
});
