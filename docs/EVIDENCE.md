# Evidence — SENTINEL 1.0.1

All results below were **measured in this environment** (Linux cloud container, headless Chromium 1243 via Playwright, Node 22.23.5) on a local server bound to 127.0.0.1. Nothing was run on a physical device, in Safari/WebKit, or on a public deployment. Raw outputs are in `evidence/`.

## Status at a glance

| Stage | Status |
|---|---|
| Implemented | ✅ every feature in the brief |
| Tested automatically | ✅ 27/27 gate · 37/37 unit · 26/26 e2e (Chromium, including 4 emulated mobile profiles) |
| Independent review | ✅ done in two passes: 7 confirmed findings (2 high), all fixed. Re-verification confirmed the fixes and found 1 new low defect (R8), also fixed with a test |
| Merged | Local git `main` only (no remote) |
| Deployed | ❌ not authorised, so none |
| Mobile | Device **emulation** only (viewport, DPR, touch, UA): iPhone SE, iPhone 13, Pixel 7, iPad Mini, all passing (`tests/e2e/mobile.test.cjs`, `evidence/screenshots-mobile-chromium/`). No physical device |
| WebKit | WebKit download is blocked by this environment's network policy, so it runs in GitHub Actions CI (see the deployment section once published) |

## Acceptance criteria → proof

| Brief criterion | Test / file |
|---|---|
| CRUD persists after reload | e2e `CRUD persists across reload, with confirmation on delete` |
| Invalid input rejected | e2e `invalid input is rejected inline…`; unit `model.test.mjs` (required, length, enum, range, date, links, credentials) |
| Malicious text rendered inert | e2e `malicious text is rendered inert everywhere` (img/script/svg payloads in names, notes, report) |
| Invalid backup leaves data unchanged | e2e `backup round-trip and invalid backups…` (6 crafted files + cancel); 21 unit cases in `backup.test.mjs` |
| Backup round-trip | same e2e (export → erase → restore → identical IndexedDB content) + unit round-trip |
| Risk score boundaries | unit (all 25 pairs, out-of-range, bands 4/5, 9/10, 14/15, 25) + e2e (form preview and cards) |
| Linked records stay consistent | e2e `linked records stay consistent…` (including interrupted write) + `[R1/R2] two tabs…` + unit integrity |
| Navigation and keyboard focus | e2e `keyboard: skip link, focus on navigation, dialog focus trap and return`; `[R4]` |
| French/English switching | e2e `French / English switching…`; unit key parity + every enum label |
| 320/390/430/768/1440 px without overflow | e2e `no horizontal overflow…` (7 screens × 2 data states × 5 widths + dialog); screenshots `evidence/screenshots/` |
| Reduced motion | e2e `reduced motion disables animations and transitions` |
| Offline reload after first load | e2e `works offline after first successful load…` (reload of 4 routes offline + offline write) |
| Manifest/icons | e2e `manifest and icons are valid and served` (PNG sizes checked from file headers) |
| Accessible forms and contrast | axe-core 4.10.3: **0 violations** in 34 page states (light/dark, empty/filled, form with errors, confirm dialog, FR first run): `evidence/axe-report.json` |
| Printable report | e2e `printable report…`: print CSS hides chrome; `evidence/report-sample.pdf`, `evidence/report-sample.md` |
| Optional labelled sample data | e2e mark-done test (load → remove → empty state); badge “Sample” on every record, banner, report warning |

## Quality Gate (`npm run gate`) — 27/27

`evidence/quality-gate.txt`. It covers file presence, manifest, secrets scan, dangerous sinks, strict CSP, inline code, noopener, external URLs, version consistency, the service worker precache list ↔ files, i18n keys, size budgets (JS budget revised 120 → 125 kB, see decision D7), no runtime dependencies, and JS syntax.

## Performance: Lighthouse 12.6.1 (lab, simulated throttling, local server with gzip)

| | Perf | A11y | Best practices | SEO | FCP | LCP | TBT | CLS | Transfer |
|---|---|---|---|---|---|---|---|---|---|
| Mobile | 100 | 100 | 100 | 60* | 1.2 s | 1.5 s | 60 ms | 0 | 62 KiB |
| Desktop | 100 | 100 | 100 | 60* | 0.3 s | 0.4 s | 0 ms | 0 | 62 KiB |

\*SEO 60 because of the deliberate `noindex` (private tool, no authorised domain). These are **lab** results, not field (CrUX) data. Before gzip and modulepreload (same conditions, 1.0.0), mobile was Perf 98, LCP 2.3 s, 168 KiB. Reports: `evidence/lighthouse/`.

## Security

- OWASP ZAP 2.16.1, **passive only**: 0 High / 0 Medium / 0 Low, 3 informational (`evidence/zap/`).
- ESLint security: 0 errors, 123 warnings, triaged in SECURITY.md (`evidence/eslint.txt`).
- npm audit: 0 vulnerabilities (`evidence/npm-audit.json`).

## Independent review (sub-agent, read-only, commit a93a954)

| # | Finding | Severity | Status (1.0.1) | Regression test |
|---|---|---|---|---|
| R1 | Two tabs: “Remove sample data” in a stale tab wiped a record created in the other tab | High | Fixed: every mutation reads, validates and writes in one transaction (`db.mutate`), and other tabs refresh via BroadcastChannel | `[R1/R2]` |
| R2 | Stale tab could add a task to a deleted risk (dangling link, export not re-importable) or resurrect a deleted record | High | Fixed: links and existence validated against the database inside the transaction | `[R1/R2]` |
| R3 | Unvalidated `?status=` from the URL; a persistent status filter hid matrix-cell results | Medium | Fixed: allow-listed values, filter reset with matrix/untreated filters | `[R3]` |
| R4 | “Mark done” dropped keyboard focus to `<body>` | Medium | Fixed: fallback to the same record's Edit button, then the heading | `[R4]` |
| R5 | Backup/report file names used the UTC date | Low | Fixed: local date | `[R5/R6/R7]` |
| R6 | Markdown export passed raw HTML/links through | Low | Fixed: HTML entity-encoded, Markdown syntax escaped | `[R5/R6/R7]` |
| R7 | Malformed URL encoding → 500 on the dev server | Info | Fixed: 400 | `[R5/R6/R7]` |
| S1 | (suspected) SW install could cache stale modules from the HTTP cache | Medium | Fixed defensively: `cache: 'reload'` | offline test |
| S2–S3 | (suspected) empty transaction error; no abort if `put` throws; stale connection after upgrade | Low | Fixed in `db.js` | covered by suites |
| R8 | **Introduced by the R1 fix** (found by re-verification): a refresh triggered by another tab wiped text being typed in the search box | Low | Fixed: remote changes wait until no text field is focused and no dialog is open, then apply on blur | `[R8]` |

Re-verification pass (same reviewer, commit b59a9dc): R1–R7 and S1–S3 confirmed FIXED, using its own scripts, including a mode with BroadcastChannel disabled that tests the transaction guard on its own.

Residual (not fixed, minor): the counts shown in a delete confirmation are computed from the tab's copy, which is normally fresh thanks to BroadcastChannel. The deletion itself always uses the current database. Markdown export shows escaped characters such as `a\_b` in plain-text viewers (cosmetic).

## Screenshots (real captures, Chromium, `evidence/screenshots/`)

`{320,390,430,768,1440}-{dashboard,assets,risks,incidents,tasks,report,data}.png` with sample data, `*-risk-form-errors.png`, `390-dark-fr-*.png`, `390-first-run-empty.png`.
