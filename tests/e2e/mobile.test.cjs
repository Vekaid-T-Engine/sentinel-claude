// Mobile validation by DEVICE EMULATION (viewport, devicePixelRatio, touch, mobile user agent).
// This is not a test on a physical phone; the engine is the one selected by BROWSER (default Chromium).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { devices } = require('playwright');
const { setup, dbDump, EVIDENCE, ENGINE } = require('./helpers.cjs');

const PROFILES = ['iPhone SE', 'iPhone 13', 'Pixel 7', 'iPad Mini'];
const SHOTS = path.join(EVIDENCE, `screenshots-mobile-${ENGINE}`);

for (const name of PROFILES) {
  test(`${name} (emulated): touch journey, no overflow, tap targets ≥ 44 px, offline`, async () => {
    // `defaultBrowserType` is not a context option.
    const { defaultBrowserType, ...profile } = devices[name];
    void defaultBrowserType;
    const { page, context, close, url, errors } = await setup(profile);
    fs.mkdirSync(SHOTS, { recursive: true });
    try {
      assert.equal(await page.evaluate(() => matchMedia('(pointer: coarse)').matches), true, 'touch device');
      await page.getByRole('button', { name: 'Explore with sample data' }).tap();
      await page.getByText(/Sample data is loaded/).waitFor();
      // Bottom tab bar on phones, sidebar on tablets
      await page.locator('nav a[href="#/risks"]').tap();
      await page.getByRole('heading', { name: 'Risk register', level: 1 }).waitFor();
      // Touch: open the matrix-filtered list, create a risk with the segmented scale
      await page.getByRole('button', { name: 'Add risk' }).first().tap();
      const dlg = page.locator('#form-dialog');
      await dlg.getByLabel(/^Title/).fill('Shared tablet without PIN');
      await dlg.locator('.seg', { hasText: /^3/ }).first().tap();
      await dlg.locator('.seg', { hasText: /^4/ }).nth(1).tap();
      assert.match(await dlg.locator('.score-preview').textContent(), /Score: 12 \/ 25 — High/);
      await dlg.getByRole('button', { name: 'Save' }).tap();
      await page.getByRole('heading', { name: 'Shared tablet without PIN' }).waitFor();
      // Layout checks on every screen
      for (const r of ['', 'assets', 'risks', 'incidents', 'tasks', 'report', 'data']) {
        await page.goto(`${url}#/${r}`);
        await page.waitForSelector('#page-title');
        const res = await page.evaluate(() => {
          const doc = document.documentElement;
          const small = [...document.querySelectorAll('#view button, #view a, #nav a, .topbar a, .topbar button')]
            .filter((el) => el.offsetParent !== null)
            .map((el) => el.getBoundingClientRect())
            .filter((b) => b.height < 44 || b.width < 44).length;
          return { over: doc.scrollWidth - doc.clientWidth, small };
        });
        assert.equal(res.over, 0, `overflow on /${r}`);
        assert.equal(res.small, 0, `tap targets < 44 px on /${r}`);
      }
      await page.goto(`${url}#/`);
      await page.waitForTimeout(4200);
      await page.screenshot({ path: path.join(SHOTS, `${name.replace(/\s+/g, '-')}-dashboard.png`), caret: 'initial' });
      // Offline after first load (service workers are unsupported by Playwright's WebKit on Linux)
      if (ENGINE !== 'webkit') {
        await page.evaluate(() => navigator.serviceWorker.ready);
        await page.reload();
        await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
        await context.setOffline(true);
        await page.reload();
        await page.getByRole('heading', { name: 'Overview', level: 1 }).waitFor();
        await context.setOffline(false);
      }
      const db = await dbDump(page);
      assert.ok(db.risks.some((r) => r.title === 'Shared tablet without PIN'));
      assert.deepEqual(errors.filter((e) => !/ERR_INTERNET_DISCONNECTED/.test(e)), []);
    } finally { await close(); }
  });
}
