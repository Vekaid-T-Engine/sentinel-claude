// Verifies a PUBLIC deployment of SENTINEL (read-only checks + an in-browser journey on a fresh profile).
// Usage: node scripts/verify-deployment.cjs https://<owner>.github.io/<repo>/  → writes evidence/deployment/report.json
const playwright = require('playwright');

const ENGINE = process.env.BROWSER === 'webkit' ? 'webkit' : 'chromium';
const fs = require('fs');
const path = require('path');

const base = process.argv[2];
const local = /^http:\/\/127\.0\.0\.1:\d+\/$/.test(base || ''); // dry run only
if (!base || (!local && !/^https:\/\/[\w.-]+\/([\w.-]+\/)?$/.test(base))) {
  console.error('Usage: node scripts/verify-deployment.cjs https://host/path/');
  process.exit(2);
}
const OUT = path.join(__dirname, '..', 'evidence', process.argv[3] || 'deployment');
const FILES = ['', 'index.html', 'manifest.webmanifest', 'sw.js', 'css/app.css?v=', 'js/app.js?v=', 'js/model.js', 'js/backup.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: Boolean(ok), detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${detail}]` : ''}`); };

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const version = (await (await fetch(`${base}index.html`)).text()).match(/name="version" content="([\d.]+)"/)?.[1];
  check('index.html served with version meta', Boolean(version), version);
  const headers = {};
  for (const f of FILES) {
    const url = base + f.replace(/\?v=$/, `?v=${version}`);
    const res = await fetch(url, { redirect: 'manual' });
    headers[f || '/'] = Object.fromEntries(res.headers);
    check(`200 ${f || '/'}`, res.status === 200, `${res.status} ${res.headers.get('content-type')}`);
  }
  let httpRes = null;
  if (!local) {
    try {
      httpRes = await fetch(base.replace('https://', 'http://'), { redirect: 'manual' });
    } catch (e) {
      // Some networks (e.g. HTTPS-only egress proxies) cannot issue plain-HTTP requests: report, don't guess.
      results.push({ name: 'HTTP redirects to HTTPS', ok: null, detail: `not verifiable from this network: ${e.cause?.code || e.message}` });
      console.log(`SKIP  HTTP redirects to HTTPS  [not verifiable from this network]`);
    }
  }
  if (httpRes) check('HTTP redirects to HTTPS', [301, 308].includes(httpRes.status) && (httpRes.headers.get('location') || '').startsWith('https://'), `${httpRes.status} → ${httpRes.headers.get('location')}`);
  check('robots noindex meta present (private tool)', /<meta name="robots" content="noindex">/.test(await (await fetch(base)).text()));
  check('no repository internals published', (await fetch(`${base}package.json`)).status === 404 && (await fetch(`${base}tests/unit/model.test.mjs`)).status === 404);
  const manifest = await (await fetch(`${base}manifest.webmanifest`)).json();
  check('manifest start_url/scope relative', manifest.start_url === './' && manifest.scope === './');

  // Use the environment's HTTPS proxy when one is configured (TLS verification stays on).
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const browser = await playwright[ENGINE].launch(proxy && !local ? { proxy: { server: proxy } } : {});
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const errors = [];
  const external = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let capturing = false; // WebKit: page.screenshot() injects a <style> our CSP blocks (tool artefact)
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    if (capturing && ENGINE === 'webkit' && /Refused to apply a stylesheet/.test(m.text())) return;
    errors.push(m.text());
  });
  page.on('request', (r) => { if (!r.url().startsWith(base) && !/^(blob|data):/.test(r.url())) external.push(r.url()); });
  await page.goto(base);
  await page.waitForSelector('#page-title');
  check('app boots on public URL', true, await page.locator('#page-title').textContent());
  const csp = await page.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content');
  check('CSP meta enforced (no unsafe-*)', csp && !/unsafe-/.test(csp));
  const skip = (name, why) => { results.push({ name, ok: null, detail: why }); console.log(`SKIP  ${name}  [${why}]`); };
  if (ENGINE === 'webkit') {
    // Registration only: Playwright WebKit on Linux cannot emulate offline under a service worker.
    check('service worker registered', await page.evaluate(async () => Boolean(await navigator.serviceWorker.ready)));
  } else {
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    check('service worker controls the page', true);
  }
  // CRUD on the public URL (data stays in this throwaway browser profile)
  await page.getByRole('button', { name: /Add a first asset|Ajouter un premier actif/ }).click();
  await page.locator('#form-dialog input[name=name]').fill('Deployment check asset');
  await page.locator('#form-dialog button[type=submit]').click();
  await page.goto(`${base}#/assets`);
  await page.getByRole('heading', { name: 'Deployment check asset' }).waitFor();
  if (ENGINE === 'webkit') skip('offline reload works with data intact', 'offline + service worker not supported by Playwright WebKit on Linux');
  else await context.setOffline(true);
  for (const r of ENGINE === 'webkit' ? [] : ['', 'assets', 'report', 'data']) {
    await page.goto(`${base}#/${r}`);
    await page.reload();
    await page.waitForSelector('#page-title');
  }
  await page.goto(`${base}#/assets`);
  await page.getByRole('heading', { name: 'Deployment check asset' }).waitFor();
  if (ENGINE !== 'webkit') {
    check('offline reload works with data intact', true);
    await context.setOffline(false);
  }
  // Anti-clickjacking: a third-party page framing the app must get a refusal, not the UI.
  const attacker = await (await browser.newContext()).newPage(); // separate context = third-party site
  await attacker.setContent(`<iframe id="f" src="${base}" width="390" height="600"></iframe>`);
  const framed = attacker.frameLocator('#f');
  await framed.locator('p.noscript').waitFor({ timeout: 15000 }).catch(() => {});
  check('refuses to render inside a third-party frame', (await framed.locator('p.noscript').count()) === 1 && (await framed.locator('#view').count()) === 0);
  await attacker.close();
  await page.goto(`${base}#/`);
  await page.waitForTimeout(4000);
  capturing = true;
  await page.screenshot({ path: path.join(OUT, `public-url-390-${ENGINE}.png`), caret: 'initial' });
  await page.waitForTimeout(100);
  capturing = false;
  check('no JS errors', errors.filter((e) => !/INTERNET_DISCONNECTED/.test(e)).length === 0, errors.join(' | '));
  check('no third-party requests', external.length === 0, external.join(', '));
  await browser.close();

  const report = { base, engine: ENGINE, version, checkedAt: new Date().toISOString(), results, headers };
  fs.writeFileSync(path.join(OUT, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  const failed = results.filter((r) => r.ok === false).length;
  const skipped = results.filter((r) => r.ok === null).length;
  console.log(`\n${results.length - failed - skipped}/${results.length} deployment checks passed, ${failed} failed, ${skipped} not verifiable here`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
