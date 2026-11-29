// Phase "before": install the live PWA (1.0.4) in a persistent profile with user data.
// Phase "after": reopen the SAME profile once 1.0.5 is deployed and observe the update path.
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs');
const BASE = 'https://vekaid-t-engine.github.io/sentinel-claude/';
const [phase, dir, out] = process.argv.slice(2);
(async () => {
  const ctx = await chromium.launchPersistentContext(dir, { proxy: { server: process.env.HTTPS_PROXY }, viewport: { width: 390, height: 844 } });
  const page = ctx.pages()[0] || await ctx.newPage();
  const log = [];
  const note = (k, v) => { log.push({ t: new Date().toISOString(), k, v }); console.log(k, JSON.stringify(v)); };
  const state = async () => page.evaluate(async () => ({
    htmlVersion: document.querySelector('meta[name=version]')?.content,
    controller: navigator.serviceWorker.controller?.scriptURL || null,
    caches: await caches.keys(),
    assets: await new Promise((res) => { const o = indexedDB.open('sentinel'); o.onsuccess = () => { const r = o.result.transaction('assets').objectStore('assets').getAll(); r.onsuccess = () => res(r.result.map((a) => a.name)); }; }),
    toast: [...document.querySelectorAll('.toast')].map((t) => t.textContent),
  }));
  await page.goto(BASE);
  await page.waitForSelector('#page-title');
  if (phase === 'before') {
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload(); await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await page.goto(`${BASE}#/assets`);
    await page.getByRole('button', { name: /Add (a first )?asset/ }).first().click();
    await page.locator('#form-dialog input[name=name]').fill('Installed-before-update asset');
    await page.locator('#form-dialog button[type=submit]').click();
    await page.getByRole('heading', { name: 'Installed-before-update asset' }).waitFor();
    note('before', await state());
  } else {
    note('first load after deploy (served by old SW)', await state());
    // The browser checks sw.js on navigation; the new worker installs, activates (skipWaiting + claim) and the app offers a reload.
    await page.waitForFunction(() => [...document.querySelectorAll('.toast')].some((t) => /new version|nouvelle version/i.test(t.textContent)), null, { timeout: 60000 })
      .then(() => note('update toast shown', true)).catch(() => note('update toast shown', false));
    note('after controllerchange', await state());
    await page.reload(); await page.waitForSelector('#page-title');
    await page.goto(`${BASE}#/assets`); await page.waitForTimeout(500);
    note('after reload', await state());
    await page.screenshot({ path: out.replace(/\.json$/, '.png') });
  }
  fs.writeFileSync(out, JSON.stringify(log, null, 2));
  await ctx.close();
})().catch((e) => { console.error(e); process.exit(1); });
