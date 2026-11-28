const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { setup, EVIDENCE, ROOT } = require('./helpers.cjs');

const AXE = fs.readFileSync(path.join(ROOT, 'node_modules', 'axe-core', 'axe.min.js'), 'utf8');
const ROUTES = ['', 'assets', 'risks', 'incidents', 'tasks', 'report', 'data'];

async function axe(page) {
  if (!(await page.evaluate(() => Boolean(window.axe)))) await page.addScriptTag({ content: AXE });
  return page.evaluate(async () => {
    // Measure the final state: wait for entrance animations (opacity < 1 would skew contrast).
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})));
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, target: v.nodes[0].target.join(' ') }));
  });
}

test('axe-core: no WCAG A/AA violations on every screen, light and dark, empty and filled, with dialogs', async () => {
  const report = {};
  for (const colorScheme of ['light', 'dark']) {
    // addScriptTag needs inline script: run axe in a context where CSP is bypassed (test-only).
    const { page, close, url } = await setup({ colorScheme, bypassCSP: true });
    try {
      for (const r of ROUTES) {
        await page.goto(`${url}#/${r}`);
        await page.waitForSelector('#page-title');
        report[`${colorScheme} empty /${r}`] = await axe(page);
      }
      await page.goto(`${url}#/`);
      await page.getByRole('button', { name: 'Explore with sample data' }).click();
      await page.getByText(/Sample data is loaded/).waitFor();
      await page.waitForTimeout(300);
      for (const r of ROUTES) {
        await page.goto(`${url}#/${r}`);
        await page.waitForSelector('#page-title');
        await page.waitForTimeout(250);
        report[`${colorScheme} sample /${r}`] = await axe(page);
      }
      await page.goto(`${url}#/risks`);
      await page.getByRole('button', { name: 'Add risk' }).click();
      await page.locator('#form-dialog').getByRole('button', { name: 'Save' }).click(); // show errors
      await page.waitForTimeout(250);
      report[`${colorScheme} risk form with errors`] = await axe(page);
      await page.keyboard.press('Escape');
      await page.locator('#form-dialog').waitFor({ state: 'hidden' });
      await page.getByRole('button', { name: /^Delete / }).first().click();
      await page.waitForTimeout(250);
      report[`${colorScheme} confirm dialog`] = await axe(page);
      // Privacy notice (first run)
      await page.evaluate(() => localStorage.setItem('sentinel.prefs.v1', JSON.stringify({ lang: 'fr', privacyAck: false })));
      await page.goto(`${url}#/`);
      await page.reload();
      await page.waitForSelector('#page-title');
      await page.waitForTimeout(250);
      report[`${colorScheme} FR privacy notice`] = await axe(page);
    } finally { await close(); }
  }
  fs.mkdirSync(EVIDENCE, { recursive: true });
  fs.writeFileSync(path.join(EVIDENCE, 'axe-report.json'), `${JSON.stringify(report, null, 2)}\n`);
  const failing = Object.entries(report).filter(([, v]) => v.length);
  assert.deepEqual(failing, [], JSON.stringify(failing, null, 2));
});

test('keyboard: skip link, focus on navigation, dialog focus trap and return', async () => {
  const { page, close } = await setup();
  try {
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.className), 'skip');
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'main');
    // Regression: the skip link must not be treated as a route (was rendering "Page not found").
    assert.equal(await page.locator('#page-title').textContent(), 'Overview');
    // Navigate with keyboard to Risks: focus moves to the page heading
    await page.locator('nav a[href="#/risks"]').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'page-title');
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Risk register');
    assert.equal(await page.locator('nav a[href="#/risks"]').getAttribute('aria-current'), 'page');
    // Open dialog with keyboard, focus goes into it, Tab stays inside, Escape returns focus
    await page.getByRole('button', { name: 'Add risk' }).first().focus();
    await page.keyboard.press('Enter');
    await page.locator('#form-dialog[open]').waitFor();
    assert.equal(await page.evaluate(() => document.activeElement.name), 'title');
    for (let i = 0; i < 40; i += 1) {
      await page.keyboard.press('Tab');
      assert.ok(await page.evaluate(() => document.getElementById('form-dialog').contains(document.activeElement)), `tab ${i} stays in dialog`);
    }
    await page.keyboard.press('Escape');
    await page.locator('#form-dialog').waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Add risk');
    // Dirty form: Escape asks before discarding
    await page.keyboard.press('Enter');
    await page.keyboard.type('Draft risk');
    await page.keyboard.press('Escape');
    await page.locator('#confirm-dialog').getByText('Discard your changes?').waitFor();
    await page.keyboard.press('Enter'); // focus is on Cancel (keep editing)
    assert.equal(await page.locator('#form-dialog').getAttribute('open'), '');
    assert.equal(await page.locator('#form-dialog input[name=title]').inputValue(), 'Draft risk');
    // Scale radios operable with arrow keys
    await page.locator('#form-dialog input[type=radio][value="1"]').first().focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('#form-dialog input[type=radio]:checked').first().getAttribute('value'), '3');
  } finally { await close(); }
});

test('French / English switching updates content, lang attribute and persists', async () => {
  const { page, close, url } = await setup({ lang: 'en' });
  try {
    await page.getByRole('button', { name: 'Explore with sample data' }).click();
    await page.getByText(/Sample data is loaded/).waitFor();
    assert.equal(await page.getAttribute('html', 'lang'), 'en');
    await page.getByRole('button', { name: /Passer en français/ }).click();
    await page.getByRole('heading', { name: 'Synthèse', level: 1 }).waitFor();
    assert.equal(await page.getAttribute('html', 'lang'), 'fr');
    assert.equal(await page.locator('nav a[href="#/risks"]').textContent(), 'Risques');
    await page.goto(`${url}#/risks`);
    await page.getByRole('button', { name: 'Ajouter un risque' }).first().waitFor();
    await page.getByText('Critique').first().waitFor();
    await page.reload();
    await page.getByRole('heading', { name: 'Registre des risques' }).waitFor();
    // No untranslated English left in visible UI chrome
    const text = (await page.locator('#nav').innerText()) + (await page.locator('.page-head').innerText()) + (await page.locator('.filters').innerText());
    for (const w of ['Overview', 'Assets', 'Search', 'Status', 'Add risk']) assert.ok(!text.includes(w), `"${w}" untranslated`);
    // Browser language detection for first visit
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForSelector('#page-title');
    assert.equal(await page.getAttribute('html', 'lang'), 'en', 'navigator language en-US → English');
    await page.getByRole('button', { name: /Passer en français/ }).click();
    await page.goto(`${url}#/data`);
    await page.getByRole('radio', { name: 'English' }).check({ force: true });
    await page.getByRole('heading', { name: 'Data & settings' }).waitFor();
  } finally { await close(); }
});

test('reduced motion disables animations and transitions', async () => {
  const { page, close } = await setup({ reducedMotion: 'reduce' });
  try {
    const d = await page.evaluate(() => {
      const v = getComputedStyle(document.querySelector('.view'));
      const b = getComputedStyle(document.querySelector('.btn') || document.querySelector('.lang-btn'));
      return { anim: v.animationDuration, trans: b.transitionDuration };
    });
    assert.ok(parseFloat(d.anim) <= 0.001, d.anim);
    assert.ok(d.trans.split(',').every((x) => parseFloat(x) <= 0.001), d.trans);
  } finally { await close(); }
  const normal = await setup({ reducedMotion: 'no-preference' });
  try {
    const anim = await normal.page.evaluate(() => getComputedStyle(document.querySelector('.view')).animationDuration);
    assert.ok(parseFloat(anim) > 0.05, `animations exist without the preference (${anim})`);
  } finally { await normal.close(); }
});
