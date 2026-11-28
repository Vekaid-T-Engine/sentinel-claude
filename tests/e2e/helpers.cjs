// Shared helpers for end-to-end tests: isolated local server on a random port + fresh browser context.
const playwright = require('playwright');

// BROWSER=webkit|firefox runs the same suite on another engine (default: chromium).
const ENGINE = ['chromium', 'webkit', 'firefox'].includes(process.env.BROWSER) ? process.env.BROWSER : 'chromium';
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const EVIDENCE = path.join(ROOT, 'evidence');

async function startServer(serverOptions = {}) {
  // eslint-disable-next-line no-unsanitized/method -- constant path to the repo's own server module
  const { createServer } = await import(path.join(ROOT, 'scripts', 'serve.mjs'));
  const server = createServer(serverOptions);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  return { server, url: `http://127.0.0.1:${port}/` };
}

async function setup({ lang = 'en', ack = true, viewport = { width: 390, height: 844 }, serverOptions, ...ctxOpts } = {}) {
  const { server, url } = await startServer(serverOptions);
  const browser = await playwright[ENGINE].launch();
  const context = await browser.newContext({ viewport, acceptDownloads: true, ...ctxOpts });
  const page = await context.newPage();
  const errors = [];
  // WebKit reports an aborted service-worker script fetch (test reloads during registration) as a page
  // error; registration is retried on the next load. Only this exact engine-specific message is ignored.
  const transient = (m) => ENGINE === 'webkit' && /sw\.js due to access control checks/.test(m);
  page.on('pageerror', (e) => { if (!transient(e.message)) errors.push(`pageerror: ${e.message}`); });
  // WebKit: page.screenshot() injects a <style> that our strict CSP blocks (a test-tool artefact).
  // Ignored only while a screenshot taken through snap() is in progress.
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    if (ENGINE === 'webkit' && page.__capturing && /Refused to apply a stylesheet/.test(m.text())) return;
    errors.push(`console: ${m.text()}`);
  });
  await page.goto(url);
  await page.evaluate(([l, a]) => localStorage.setItem('sentinel.prefs.v1', JSON.stringify({ lang: l, privacyAck: a, theme: 'system' })), [lang, ack]);
  await page.reload();
  await page.waitForSelector('#page-title');
  const close = async () => { await browser.close(); await new Promise((r) => server.close(r)); };
  return { browser, context, page, url, errors, close };
}

// Read raw IndexedDB content from the page (independent of the UI).
async function dbDump(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open('sentinel');
    open.onsuccess = () => {
      const db = open.result;
      const stores = ['assets', 'risks', 'incidents', 'tasks'];
      const tx = db.transaction(stores);
      const out = {};
      let n = 0;
      for (const s of stores) {
        const r = tx.objectStore(s).getAll();
        r.onsuccess = () => { out[s] = r.result; n += 1; if (n === stores.length) { db.close(); resolve(out); } };
      }
    };
    open.onerror = () => reject(open.error);
  }));
}

async function fillAsset(page, { name, criticality = 'high', notes = '' }) {
  await page.getByRole('button', { name: /Add (a first )?asset/ }).first().click();
  const dlg = page.locator('#form-dialog');
  await dlg.getByLabel(/^Name/).fill(name);
  await dlg.getByLabel(/^Criticality/).selectOption(criticality);
  if (notes) await dlg.getByLabel(/^Notes/).fill(notes);
  await dlg.getByRole('button', { name: 'Save' }).click();
}

async function pickScale(dlg, legend, n) {
  await dlg.getByRole('group', { name: new RegExp(`^${legend}`) }).locator(`input[value="${n}"]`).check({ force: true });
}

async function fillRisk(page, { title, l, i, assets = [] }) {
  await page.goto(`${page.url().split('#')[0]}#/risks`);
  await page.getByRole('button', { name: 'Add risk' }).first().click();
  const dlg = page.locator('#form-dialog');
  await dlg.getByLabel(/^Title/).fill(title);
  await pickScale(dlg, 'Likelihood', l);
  await pickScale(dlg, 'Impact', i);
  for (const a of assets) await dlg.getByLabel(a, { exact: true }).check();
  await dlg.getByRole('button', { name: 'Save' }).click();
  await page.locator('#form-dialog').waitFor({ state: 'hidden' });
}

async function snap(page, opts) {
  page.__capturing = true;
  try {
    await page.screenshot({ caret: 'initial', ...opts });
    await page.waitForTimeout(50); // let console events of the capture arrive
  } finally {
    page.__capturing = false;
  }
}

module.exports = { ENGINE, snap, setup, dbDump, fillAsset, fillRisk, pickScale, EVIDENCE, ROOT };
