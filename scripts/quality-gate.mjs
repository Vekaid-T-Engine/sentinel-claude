// SENTINEL Quality Gate — static, passive checks on the shipped files. Exit code 1 on any failure.
// Adapted from the workflow's Quality Gate list (PWA files, manifest, secrets, eval, CSP, noopener,
// asset versioning, SW references, size budgets) plus checks specific to this codebase.
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: Boolean(ok), detail });
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const walk = (dir) => readdirSync(join(ROOT, dir), { withFileTypes: true })
  .flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]));

const SHIPPED = ['index.html', 'manifest.webmanifest', 'sw.js', ...walk('css'), ...walk('js'), ...walk('icons')];
const TEXT = SHIPPED.filter((f) => /\.(html|js|css|webmanifest|svg)$/.test(f));

// 1. Required PWA files
for (const f of ['index.html', 'manifest.webmanifest', 'sw.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png']) {
  check(`file present: ${f}`, existsSync(join(ROOT, f)));
}

// 1b. Every shipped JS file parses (catches broken edits before any browser test)
import { execFileSync } from 'node:child_process';
const syntaxErrors = SHIPPED.filter((f) => f.endsWith('.js')).filter((f) => {
  try { execFileSync(process.execPath, ['--check', join(ROOT, f)], { stdio: 'pipe' }); return false; } catch { return true; }
});
check('all shipped JS files parse', syntaxErrors.length === 0, syntaxErrors.join(', '));

// 2. Manifest JSON valid
let manifest = null;
try { manifest = JSON.parse(read('manifest.webmanifest')); } catch { /* reported below */ }
check('manifest is valid JSON with name, start_url, display, icons', manifest && manifest.name && manifest.start_url && manifest.display && manifest.icons?.length >= 3);

// 3. Secrets patterns (whole repository text files, excluding node_modules/evidence)
const SECRET_RE = [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\bAKIA[0-9A-Z]{16}\b/, /\bgh[pousr]_[A-Za-z0-9]{36,}\b/, /\bxox[abprs]-[A-Za-z0-9-]{10,}/, /\bsk-[A-Za-z0-9]{32,}\b/, /\bAIza[0-9A-Za-z_-]{35}\b/];
const repoText = walk('.').filter((f) => !/^(node_modules|evidence|\.git)\b/.test(f) && /\.(js|mjs|cjs|html|css|json|md|webmanifest|yml|svg)$/.test(f));
const secretHits = repoText.filter((f) => !/tests\/|model\.js$|quality-gate\.mjs$/.test(f) && SECRET_RE.some((re) => re.test(read(f))));
check('no secret patterns in repository', secretHits.length === 0, secretHits.join(', '));

// 4. Dangerous sinks in shipped code
const SINKS = /\beval\s*\(|new\s+Function\s*\(|\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML|document\.write|setTimeout\s*\(\s*['"`]|setInterval\s*\(\s*['"`]|javascript:/;
const sinkHits = SHIPPED.filter((f) => f.endsWith('.js') && SINKS.test(read(f).replace(/\/\/.*$/gm, '')));
check('no eval / Function / innerHTML / document.write / string timers in shipped JS', sinkHits.length === 0, sinkHits.join(', '));

// 5. CSP present and strict (no unsafe-*), no inline script/style/handlers in HTML
const html = read('index.html');
const csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
check('CSP meta present', csp.length > 0);
check('CSP has no unsafe-inline / unsafe-eval / wildcard', csp && !/unsafe-|\*/.test(csp), csp);
check("CSP default-src 'none', object-src 'none', base-uri 'none'", /default-src 'none'/.test(csp) && /object-src 'none'/.test(csp) && /base-uri 'none'/.test(csp));
check('no inline <script> bodies, style attributes or on* handlers in HTML',
  !/<script(?![^>]*\bsrc=)[^>]*>/.test(html) && !/\sstyle="/.test(html) && !/\son[a-z]+=/.test(html) && !/<style/.test(html));
check('referrer policy no-referrer', /name="referrer" content="no-referrer"/.test(html));

// 6. target=_blank always with noopener
const blank = TEXT.filter((f) => /target=["']?_blank/.test(read(f)) && !/noopener/.test(read(f)));
check('target=_blank links carry rel=noopener', blank.length === 0, blank.join(', '));

// 7. No third-party URLs in shipped files (offline, no tracking)
const ext = TEXT.filter((f) => /https?:\/\/(?!www\.w3\.org\/2000\/svg)/.test(read(f)));
check('no external URLs in shipped files', ext.length === 0, ext.join(', '));

// 8. Versioning consistency + SW references every shipped asset
const pkg = JSON.parse(read('package.json'));
const v = pkg.version;
const sw = read('sw.js');
check('version consistent (package, index meta, asset query, sw, data.js)',
  html.includes(`name="version" content="${v}"`) && html.includes(`app.css?v=${v}`) && html.includes(`app.js?v=${v}`)
  && sw.includes(`const VERSION = '${v}'`) && read('js/ui/data.js').includes(`VERSION = '${v}'`), v);
const swList = [...sw.matchAll(/'\.\/([^']*)'/g)].map((m) => m[1].split('?')[0]).filter(Boolean);
const shippedAssets = SHIPPED.filter((f) => f !== 'sw.js').map((f) => f.split('\\').join('/'));
const missingInSw = shippedAssets.filter((f) => !swList.includes(f));
const missingOnDisk = swList.filter((f) => !existsSync(join(ROOT, f)));
check('service worker precaches every shipped asset', missingInSw.length === 0, missingInSw.join(', '));
check('service worker references only existing files', missingOnDisk.length === 0, missingOnDisk.join(', '));

// 9. i18n keys used in code exist in both dictionaries
// eslint-disable-next-line no-unsanitized/method -- constant module path in a dev script
const { DICT } = await import(new URL('../js/i18n.js', import.meta.url));
const used = new Set();
for (const f of SHIPPED.filter((x) => x.endsWith('.js'))) {
  for (const m of read(f).matchAll(/\bt\(\s*'([a-zA-Z0-9_.]+)'/g)) used.add(m[1]);
  for (const m of read(f).matchAll(/(?:label|empty|hint|addKey|titleKey|emptyTitle|emptyBody):\s*'([a-zA-Z]+\.[a-zA-Z0-9_.]+)'/g)) used.add(m[1]);
}
for (const c of ['assets', 'risks', 'incidents', 'tasks']) for (const k of ['title', 'add', 'emptyTitle', 'emptyBody', 'new', 'editTitle']) used.add(`${c}.${k}`);
for (const m of read('js/ui/forms.js').matchAll(/\{ key: '(\w+)', kind: '(?!multi)\w+'(?!, label)/g)) used.add(`f.${m[1]}`);
for (const k of ['f.assets', 'f.risks', 'form.noAssets', 'form.noRisks']) used.add(k);
for (const m of html.matchAll(/data-i18n(?:-label)?="([^"]+)"/g)) used.add(m[1]);
const missing = [...used].filter((k) => !(k in DICT.en) || !(k in DICT.fr));
check('every literal i18n key used exists in FR and EN', missing.length === 0, missing.join(', '));

// 10. Size budgets (uncompressed bytes). JS raised 120 kB → 125 kB in 1.0.1 for the multi-tab
//     data-integrity fix (see docs/CHALLENGE_LOG.md, decision D7); transfer measured at ~61 KiB gzip.
const budget = { 'js total': [SHIPPED.filter((f) => f.endsWith('.js')), 125_000], 'css': [['css/app.css'], 40_000], 'index.html': [['index.html'], 16_000], 'icons': [walk('icons'), 120_000] };
for (const [name, [files, max]] of Object.entries(budget)) {
  const size = files.reduce((s, f) => s + statSync(join(ROOT, f)).size, 0);
  check(`size budget ${name} ≤ ${max} B`, size <= max, `${size} B`);
}

// 11. No runtime dependencies
check('no runtime dependencies (package.json "dependencies" empty)', !pkg.dependencies || Object.keys(pkg.dependencies).length === 0);

let failed = 0;
for (const r of results) {
  if (!r.ok) failed += 1;
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  [${r.detail}]` : ''}`);
}
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
