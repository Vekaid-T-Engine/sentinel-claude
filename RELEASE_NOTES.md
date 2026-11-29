# Release notes

## 1.0.5 — 2026-11-29 (iPhone acceptance round 1, branch `ux/recette-iphone-1`)

- Readability: secondary sentences and details ≥ 14 px; short labels ≥ 12 px (dock 12 px).
- Cards: status-only badges, one details line and one links line, description on 2 lines, score beside the title, Edit/Delete as 44 px icon buttons on phones. Risk cards about 20 % shorter on iPhone 13.
- New `tests/e2e/iphone-acceptance.test.cjs` (5 tests: readability, density, French completeness, touch targets + axe, CRUD persistence by touch). See `docs/ACCEPTANCE_IPHONE_1.md`.

## 1.0.4 — 2026-11-28 (public deployment)

- **Published**: https://vekaid-t-engine.github.io/sentinel-claude/, deployed by CI from `main` only when the gate and the Chromium and WebKit suites are green (publishes the `gh-pages` branch).
- **Anti-clickjacking**: GitHub Pages cannot send `frame-ancestors`/`X-Frame-Options`, so the app refuses to render inside a frame (shows a notice, no controls). Regression test R9 is engine-independent, and the public URL is checked too.
- Public deployment verifier (`scripts/verify-deployment.cjs`) uses the environment proxy and checks framing.

## 1.0.3 — 2026-11-28 (WebKit CI fixes, deployment)

- First WebKit run in CI: 18/26 passed. Causes: Playwright injecting a style into the page for screenshots, which the strict CSP blocked (tests now use `caret: 'initial'`); an aborted service-worker fetch during test reloads (the service worker now registers after `load`); offline + service worker unsupported by Playwright WebKit on Linux (that test is skipped for WebKit and reported as not verified).
- GitHub Pages deployment through Actions, gated on the gate plus the Chromium and WebKit suites.

## 1.0.2 — 2026-11-28 (deployment preparation)

- Mobile validation by device emulation (iPhone SE, iPhone 13, Pixel 7, iPad Mini). It found, and this release fixes, touch targets below 44 px (language button 36 px; matrix cells 36 px wide at 320 px) and indicator labels truncated at 320 px.
- E2E suite can run on Chromium or WebKit (`BROWSER=webkit`). The CI runs both and deploys to GitHub Pages only when the gate and both suites are green.
- `scripts/verify-deployment.cjs` checks a public URL: files, HTTPS redirect, CSP, service worker, offline reload, CRUD, no third-party requests.

## 1.0.1 — 2026-11-28 (fixes from the independent review)

- **Data integrity with several tabs open**: every change now reads, validates and writes in one IndexedDB transaction, and open tabs refresh automatically. Previously a stale tab could erase another tab's new record (removing sample data) or link a task to a deleted risk.
- Status filter only accepts known values from the URL. Matrix and “risks without a task” links reset it. New `#/risks?untreated=1` view.
- Keyboard focus stays on the record after “Mark done”.
- Backup/report file names use the local date.
- Markdown export escapes HTML and Markdown syntax.
- The service worker installs fresh files (no HTTP-cache mix). The IndexedDB code aborts the transaction on any write error and reconnects after a version change.
- Dev server returns 400 on malformed URLs. The Quality Gate also checks JS syntax (27 checks).
- Changes from other tabs are applied once you stop typing, so text in the search box or an open form is never lost.
- The JS size budget moved from 120 to 125 kB for these fixes (documented decision D7).

## 1.0.0 — 2026-11-28 (first release, not deployed)

### Features
- Overview with derived counts, clickable 5×5 risk matrix, risk-level breakdown, remediation progress (shown as “—” with no tasks) and next steps computed from data.
- CRUD for assets, risks (likelihood × impact 1–5, live score preview), incidents and remediation tasks (always linked to a risk). Search and status filters, plus an “overdue” filter.
- Deletion confirmations that state their cascade (tasks deleted, links removed). Prompt before discarding unsaved form changes.
- Printable report (print stylesheet, save as PDF) and Markdown export.
- Versioned JSON backup and strict, all-or-nothing restore with explicit rejection reasons.
- Optional sample data, labelled on every record, the dashboard and the report, removable in one step.
- French/English (browser detection plus a switch), light/dark/system theme, offline after first load, installable (manifest + icons, maskable, Apple touch icon).

### Security
- Strict CSP without `unsafe-*`, text-only DOM rendering, credential-like text refused, bidi/control characters stripped, backup schema allow-list, zero runtime dependencies. See SECURITY.md.

### Fixed during development (found by the tests)
- `Element.append(null)` rendered the text “null” in list screens.
- The restore success message disappeared after the re-render.
- The skip link (`#main`) was routed as a page and showed “Page not found”.
- Focus could leave modal dialogs after the last control.
- Heading order (h1 → h3) on list cards.
- Report tables broke mid-word at 320–390 px. They now stack on phones.
- Plural agreement (“1 risques liés”).

### Known limits
- No sync and no encryption at rest (disclosed). Tested in Chromium only, with no physical-device or WebKit verification. Not deployed.
