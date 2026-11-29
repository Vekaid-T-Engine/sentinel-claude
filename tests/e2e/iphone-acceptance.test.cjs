// Automated counterpart of the owner's iPhone acceptance feedback (2026-11-29), on an EMULATED iPhone 13
// (viewport 390×664, DPR 3, touch, iOS user agent). In CI this file also runs on WebKit (Safari's engine).
// It does not replace a test on a physical iPhone.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { devices } = require('playwright');
const { setup, dbDump, ROOT } = require('./helpers.cjs');

const AXE = fs.readFileSync(path.join(ROOT, 'node_modules', 'axe-core', 'axe.min.js'), 'utf8');
const { defaultBrowserType, ...IPHONE } = devices['iPhone 13'];
void defaultBrowserType;
const ROUTES = ['', 'assets', 'risks', 'incidents', 'tasks', 'report', 'data'];

async function iphone(opts = {}) {
  const env = await setup({ ...IPHONE, lang: 'fr', ...opts });
  await env.page.getByRole('button', { name: /données d’exemple/ }).tap();
  await env.page.getByText(/Des données d’exemple sont chargées/).waitFor();
  return env;
}

// Visible text nodes with their computed font size.
const visibleText = (page) => page.evaluate(() => {
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const el = w.currentNode.parentElement;
    const txt = w.currentNode.textContent.trim();
    if (!txt || !el || el.closest('.sr-only, .sprite, dialog:not([open]), noscript')) continue;
    if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') continue;
    out.push({ txt, size: parseFloat(getComputedStyle(el).fontSize), cls: el.className || el.tagName });
  }
  return { out, labels: [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')) };
});

test('[iPhone #1] secondary text readable: nothing under 12 px, sentences ≥ 14 px', async () => {
  const { page, close, url } = await iphone();
  try {
    for (const r of ROUTES) {
      await page.goto(`${url}#/${r}`);
      await page.waitForSelector('#page-title');
      const { out } = await visibleText(page);
      const tiny = out.filter((x) => x.size < 12);
      assert.deepEqual(tiny, [], `text < 12 px on /${r}`);
      // Anything longer than a short label (sentences, details, counts) must be ≥ 14 px.
      const smallSentences = out.filter((x) => x.size < 14 && x.txt.length > 16);
      assert.deepEqual(smallSentences, [], `long text < 14 px on /${r}`);
    }
  } finally { await close(); }
});

test('[iPhone #2] cards are compact: badges only for status, at most one details line + one links line', async () => {
  const { page, close, url } = await iphone();
  try {
    const budget = { assets: 260, risks: 340, incidents: 300, tasks: 300 };
    for (const [r, max] of Object.entries(budget)) {
      await page.goto(`${url}#/${r}`);
      await page.waitForSelector('.card');
      const cards = await page.evaluate(() => [...document.querySelectorAll('.card')].map((c) => ({
        h: Math.round(c.getBoundingClientRect().height),
        tags: c.querySelectorAll('.meta > *').length,
        actionRows: new Set([...c.querySelectorAll('.card-actions > *')].map((b) => Math.round(b.getBoundingClientRect().top))).size,
      })));
      for (const c of cards) {
        assert.ok(c.h <= max, `${r}: card ${c.h}px > ${max}px`);
        assert.ok(c.tags <= 3, `${r}: ${c.tags} badges`);
        assert.equal(c.actionRows, 1, `${r}: actions wrap on several rows`);
      }
    }
  } finally { await close(); }
});

test('[iPhone #3] French everywhere: screens, forms with errors, dialogs, toasts, accessible names', async () => {
  // eslint-disable-next-line no-unsanitized/method -- constant path to the repo's own module
  const { DICT } = await import(path.join(ROOT, 'js', 'i18n.js'));
  // English strings that differ from their French counterpart (placeholders removed).
  const english = new Set(Object.keys(DICT.en).filter((k) => DICT.en[k] !== DICT.fr[k])
    .flatMap((k) => DICT.en[k].split('|')).filter((v) => v.length > 3 && !/\{/.test(v)));
  const { page, close, url } = await iphone();
  const leaks = [];
  const scan = async (where) => {
    const { out, labels } = await visibleText(page);
    for (const t of [...out.map((x) => x.txt), ...labels]) if (english.has(t)) leaks.push(`${where}: ${t}`);
  };
  try {
    for (const r of ROUTES) {
      await page.goto(`${url}#/${r}`);
      await page.waitForSelector('#page-title');
      await scan(`/${r}`);
      if (!['assets', 'risks', 'incidents', 'tasks'].includes(r)) continue;
      await page.locator('.page-actions button').first().tap();
      await page.locator('#form-dialog button[type=submit]').tap();
      await page.locator('#form-dialog .form-error').waitFor();
      await scan(`/${r} form with errors`);
      await page.locator('#form-dialog input[name=title], #form-dialog input[name=name]').first().fill('x');
      await page.keyboard.press('Escape');
      await page.locator('#confirm-dialog[open]').waitFor();
      await scan(`/${r} discard dialog`);
      await page.locator('#confirm-dialog .btn-danger').tap();
      await page.locator('.card .btn-danger-text').first().tap();
      await page.locator('#confirm-dialog[open]').waitFor();
      await scan(`/${r} delete dialog`);
      await page.locator('#confirm-dialog .btn-ghost').tap();
    }
    await page.goto(`${url}#/data`);
    await page.getByRole('button', { name: 'Exporter une sauvegarde' }).tap();
    await page.locator('.toast').first().waitFor();
    await scan('toast');
    assert.deepEqual(leaks, []);
  } finally { await close(); }
});

test('[iPhone #4] touch targets ≥ 44 px on screens AND in dialogs; axe clean on iPhone in French', async () => {
  const { page, close, url } = await iphone({ bypassCSP: true }); // axe is injected as an inline script (test only)
  const small = (scope) => page.evaluate((sel) => [...document.querySelectorAll(sel)]
    .filter((el) => el.offsetParent !== null)
    .map((el) => { const b = el.getBoundingClientRect(); return { el: `${el.tagName}.${el.className}`, w: Math.round(b.width), h: Math.round(b.height) }; })
    .filter((b) => b.w < 44 || b.h < 44), scope);
  try {
    for (const r of ROUTES) {
      await page.goto(`${url}#/${r}`);
      await page.waitForSelector('#page-title');
      assert.deepEqual(await small('#view button, #view a, #view select, #view input:not([type=radio]):not([type=checkbox]):not(.file-input), #nav a, .topbar a, .topbar button'), [], `/${r}`);
      if (!(await page.evaluate(() => Boolean(window.axe)))) await page.addScriptTag({ content: AXE });
      const violations = await page.evaluate(async () => {
        await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})));
        const res = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } });
        return res.violations.map((v) => `${v.id}: ${v.nodes[0].target.join(' ')}`);
      });
      assert.deepEqual(violations, [], `axe /${r}`);
    }
    for (const r of ['assets', 'risks', 'incidents', 'tasks']) {
      await page.goto(`${url}#/${r}`);
      await page.locator('.page-actions button').first().tap();
      await page.locator('#form-dialog[open]').waitFor();
      // Inputs, selects, scale segments, checkbox rows and buttons of the form sheet.
      assert.deepEqual(await small('#form-dialog input:not([type=radio]):not([type=checkbox]), #form-dialog select, #form-dialog .seg, #form-dialog .check, #form-dialog button'), [], `form ${r}`);
      await page.locator('#form-dialog .sheet-head button').tap();
    }
  } finally { await close(); }
});

test('[iPhone #5/#6] create, edit, delete by touch; data persists after reload (emulated)', async () => {
  const { page, close, url } = await iphone();
  try {
    await page.goto(`${url}#/assets`);
    await page.getByRole('button', { name: 'Ajouter un actif' }).tap();
    await page.locator('#form-dialog').getByLabel(/^Nom/).fill('iPhone de l’accueil');
    await page.locator('#form-dialog').getByRole('button', { name: 'Enregistrer' }).tap();
    await page.getByRole('heading', { name: 'iPhone de l’accueil' }).waitFor();
    await page.reload();
    await page.getByRole('heading', { name: 'iPhone de l’accueil' }).waitFor();
    await page.getByRole('button', { name: 'Modifier iPhone de l’accueil' }).tap();
    await page.locator('#form-dialog').getByLabel(/^Nom/).fill('iPhone de l’accueil (iOS 18)');
    await page.locator('#form-dialog').getByRole('button', { name: 'Enregistrer' }).tap();
    await page.getByRole('heading', { name: 'iPhone de l’accueil (iOS 18)' }).waitFor();
    await page.reload();
    await page.getByRole('heading', { name: 'iPhone de l’accueil (iOS 18)' }).waitFor();
    await page.getByRole('button', { name: 'Supprimer iPhone de l’accueil (iOS 18)' }).tap();
    await page.locator('#confirm-dialog').getByRole('button', { name: 'Supprimer définitivement' }).tap();
    await page.getByRole('heading', { name: 'iPhone de l’accueil (iOS 18)' }).waitFor({ state: 'detached' });
    await page.reload();
    await page.waitForSelector('#page-title');
    assert.equal(await page.getByRole('heading', { name: /iPhone de l’accueil/ }).count(), 0);
    const db = await dbDump(page);
    assert.equal(db.assets.some((a) => /iPhone de l’accueil/.test(a.name)), false);
    assert.equal(db.assets.length, 4, 'sample assets untouched');
  } finally { await close(); }
});
