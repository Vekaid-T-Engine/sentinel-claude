const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { setup, dbDump, EVIDENCE, ENGINE } = require('./helpers.cjs');

const WIDTHS = [320, 390, 430, 768, 1440];
const ROUTES = ['', 'assets', 'risks', 'incidents', 'tasks', 'report', 'data'];
const SHOTS = path.join(EVIDENCE, ENGINE === 'chromium' ? 'screenshots' : `screenshots-${ENGINE}`);

async function overflow(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const over = doc.scrollWidth - doc.clientWidth;
    // Elements sticking out of the viewport (ignores the visually-hidden helpers).
    const culprits = [...document.querySelectorAll('body *')].filter((el) => {
      if (el.closest('.sr-only, .sprite, dialog:not([open]), .file-input')) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && (r.right > doc.clientWidth + 1 || r.left < -1);
    }).slice(0, 3).map((el) => `${el.tagName}.${el.className}`);
    return { over, culprits };
  });
}

test('no horizontal overflow at 320/390/430/768/1440 px on every screen and in dialogs', async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const width of WIDTHS) {
    const { page, close, url, errors } = await setup({ viewport: { width, height: width < 768 ? 844 : 900 }, deviceScaleFactor: 1 });
    try {
      for (const r of ROUTES) {
        await page.goto(`${url}#/${r}`);
        await page.waitForSelector('#page-title');
        const o = await overflow(page);
        assert.deepEqual(o, { over: 0, culprits: [] }, `${width}px empty /${r}`);
      }
      await page.goto(`${url}#/`);
      await page.getByRole('button', { name: 'Explore with sample data' }).click();
      await page.getByText(/Sample data is loaded/).waitFor();
      await page.waitForTimeout(4200); // let the toast disappear before screenshots
      for (const r of ROUTES) {
        await page.goto(`${url}#/${r}`);
        await page.waitForSelector('#page-title');
        await page.waitForTimeout(250);
        const o = await overflow(page);
        assert.deepEqual(o, { over: 0, culprits: [] }, `${width}px sample /${r}`);
        await page.screenshot({ path: path.join(SHOTS, `${width}-${r || 'dashboard'}.png`), fullPage: true, caret: 'initial' });
      }
      await page.goto(`${url}#/risks`);
      await page.getByRole('button', { name: 'Add risk' }).click();
      await page.locator('#form-dialog').getByRole('button', { name: 'Save' }).click();
      await page.waitForTimeout(300);
      assert.deepEqual(await overflow(page), { over: 0, culprits: [] }, `${width}px risk dialog`);
      await page.screenshot({ path: path.join(SHOTS, `${width}-risk-form-errors.png`), caret: 'initial' });
      assert.deepEqual(errors, []);
    } finally { await close(); }
  }
});

test('dark theme and French screenshots (evidence)', async () => {
  const { page, close, url } = await setup({ viewport: { width: 390, height: 844 }, colorScheme: 'dark', lang: 'fr' });
  try {
    await page.getByRole('button', { name: /données d’exemple/ }).click();
    await page.waitForTimeout(4200);
    for (const r of ['', 'risks', 'report']) {
      await page.goto(`${url}#/${r}`);
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(SHOTS, `390-dark-fr-${r || 'dashboard'}.png`), fullPage: true, caret: 'initial' });
    }
    await page.evaluate(() => localStorage.setItem('sentinel.prefs.v1', JSON.stringify({ lang: 'fr', privacyAck: false })));
    await page.goto(`${url}#/`);
    await page.reload();
    await page.waitForSelector('#page-title');
    await page.screenshot({ path: path.join(SHOTS, '390-dark-fr-first-run.png'), caret: 'initial' });
  } finally { await close(); }
  const empty = await setup({ viewport: { width: 390, height: 844 }, ack: false });
  try {
    await empty.page.screenshot({ path: path.join(SHOTS, '390-first-run-empty.png'), fullPage: true, caret: 'initial' });
  } finally { await empty.close(); }
});

test('manifest and icons are valid and served', async () => {
  const { page, close, url } = await setup();
  try {
    const res = await page.request.get(`${url}manifest.webmanifest`);
    assert.equal(res.status(), 200);
    assert.match(res.headers()['content-type'], /manifest\+json/);
    const m = await res.json();
    assert.equal(m.display, 'standalone');
    assert.equal(m.start_url, './');
    assert.ok(m.name && m.short_name && m.theme_color && m.background_color);
    const sizes = m.icons.map((i) => `${i.sizes}:${i.purpose}`);
    assert.ok(sizes.includes('192x192:any') && sizes.includes('512x512:any') && sizes.includes('512x512:maskable'));
    for (const icon of m.icons) {
      const r = await page.request.get(new URL(icon.src, url).href);
      assert.equal(r.status(), 200, icon.src);
      if (icon.type === 'image/png') {
        const buf = await r.body();
        const w = buf.readUInt32BE(16);
        const h = buf.readUInt32BE(20);
        assert.equal(`${w}x${h}`, icon.sizes, icon.src);
      }
    }
    const touch = await page.request.get(`${url}icons/apple-touch-icon.png`);
    assert.equal(touch.status(), 200);
  } finally { await close(); }
});

// Playwright's WebKit on Linux fails offline reloads under a service worker ("internal error"): a tool limit,
// not an app result. Offline is verified with Chromium here and on the public URL; WebKit is reported as not verified.
test('works offline after first successful load (service worker), data intact', { skip: ENGINE === 'webkit' && 'offline + service worker not supported by Playwright WebKit on Linux' }, async () => {
  const { page, context, close, url, errors } = await setup();
  try {
    await page.getByRole('button', { name: 'Explore with sample data' }).click();
    await page.getByText(/Sample data is loaded/).waitFor();
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload(); // first load under SW control
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    const before = await dbDump(page);
    await context.setOffline(true);
    for (const r of ['', 'risks', 'report', 'data']) {
      await page.goto(`${url}#/${r}`);
      await page.reload();
      await page.waitForSelector('#page-title');
    }
    await page.getByText('Ready to work offline.').waitFor();
    // Writes work offline too
    await page.goto(`${url}#/assets`);
    await page.getByRole('button', { name: 'Add asset' }).click();
    await page.locator('#form-dialog').getByLabel(/^Name/).fill('Offline-created asset');
    await page.locator('#form-dialog').getByRole('button', { name: 'Save' }).click();
    await page.getByRole('heading', { name: 'Offline-created asset' }).waitFor();
    await page.reload();
    await page.getByRole('heading', { name: 'Offline-created asset' }).waitFor();
    const after = await dbDump(page);
    assert.equal(after.assets.length, before.assets.length + 1);
    // Deep link to an unknown page offline → in-app not-found, not a browser error
    await page.goto(`${url}#/nowhere`);
    await page.getByRole('heading', { name: 'Page not found' }).waitFor();
    await context.setOffline(false);
    assert.deepEqual(errors.filter((e) => !/ERR_INTERNET_DISCONNECTED/.test(e)), []);
  } finally { await close(); }
});

test('security headers served by the local server; no third-party requests', async () => {
  const { page, close, url } = await setup();
  const external = [];
  page.on('request', (r) => { if (!r.url().startsWith(url) && !r.url().startsWith('blob:') && !r.url().startsWith('data:')) external.push(r.url()); });
  try {
    const res = await page.request.get(url);
    const hd = res.headers();
    assert.match(hd['content-security-policy'], /default-src 'none'/);
    assert.match(hd['content-security-policy'], /script-src 'self'(;|$)/);
    assert.match(hd['content-security-policy'], /frame-ancestors 'none'/);
    assert.equal(hd['x-content-type-options'], 'nosniff');
    assert.equal(hd['referrer-policy'], 'no-referrer');
    assert.equal(hd['x-frame-options'], 'DENY');
    // Path traversal and unlisted files are refused
    for (const p of ['../package.json', '%2e%2e/package.json', 'package.json', 'tests/e2e/helpers.cjs', '.git/config']) {
      assert.equal((await page.request.get(url + p)).status(), 404, p);
    }
    assert.equal((await page.request.post(url, { data: 'x' })).status(), 405);
    await page.getByRole('button', { name: 'Explore with sample data' }).click();
    for (const r of ['assets', 'risks', 'incidents', 'tasks', 'report', 'data']) {
      await page.goto(`${url}#/${r}`);
      await page.waitForSelector('#page-title');
    }
    assert.deepEqual(external, []);
    // CSP meta also present in the document (hosts that cannot set headers)
    assert.match(await page.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content'), /script-src 'self'/);
  } finally { await close(); }
});

test('printable report: print stylesheet hides app chrome; PDF and Markdown generated', async () => {
  const { page, close, url } = await setup({ viewport: { width: 1280, height: 900 } });
  try {
    await page.getByRole('button', { name: 'Explore with sample data' }).click();
    await page.getByText(/Sample data is loaded/).waitFor();
    await page.goto(`${url}#/report`);
    await page.waitForSelector('#page-title');
    await page.emulateMedia({ media: 'print' });
    for (const sel of ['.topbar', '#nav', '.page-actions']) {
      assert.equal(await page.locator(sel).evaluate((el) => getComputedStyle(el).display), 'none', sel);
    }
    assert.equal(await page.locator('.data-table').first().evaluate((el) => getComputedStyle(el).display), 'table');
    if (ENGINE === 'chromium') { // page.pdf() exists only in Chromium
      await page.pdf({ path: path.join(EVIDENCE, 'report-sample.pdf'), format: 'A4', printBackground: true });
      assert.ok(fs.statSync(path.join(EVIDENCE, 'report-sample.pdf')).size > 10000);
    }
    await page.emulateMedia({ media: 'screen' });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download (Markdown)' }).click()]);
    const md = path.join(EVIDENCE, 'report-sample.md');
    await dl.saveAs(md);
    const text = fs.readFileSync(md, 'utf8');
    assert.match(text, /^# Security report — SENTINEL/);
    assert.match(text, /This report contains fictional sample data\./);
    assert.match(text, /\| 16 \| Critical \| Phishing leads to account takeover \|/);
  } finally { await close(); }
});
