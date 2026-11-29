# SENTINEL

**Offline cybersecurity register for small businesses — French / English PWA.**

**Live:** https://vekaid-t-engine.github.io/sentinel-claude/ · **Repository:** https://github.com/Vekaid-T-Engine/sentinel-claude

SENTINEL helps a small team keep track of what it must protect, what could go wrong, what did go wrong and what is being done about it, without an account, a server or a subscription.

- **Overview**: counts derived from your records (assets, active risks, open incidents, open/overdue tasks, remediation progress), a 5×5 risk matrix you can click to filter, and next steps computed from real data. Nothing is invented: with no data the screen shows an empty state, and progress is “—” when there is no task.
- **Assets**: inventory with type, criticality, owner and notes.
- **Risk register**: likelihood × impact (1–5 each), score 1–25 and level, status, treatment, owner, linked assets.
- **Incident log**: date, severity, status, description, actions taken, linked assets and risks.
- **Remediation tasks**: always linked to a risk; status, due date, owner, overdue detection, one-tap “mark done”.
- **Report**: printable (print / save as PDF) and downloadable as Markdown.
- **Backup**: versioned JSON export and **validated restore** (all-or-nothing).
- **Sample data** (optional): fictional records, labelled “Sample”, removable in one step.
- Every record can be edited and deleted, and every deletion asks for confirmation and states its side effects.
- French / English, light / dark / system theme, works offline after the first load, installable.

> **Privacy**: data is stored in this browser’s IndexedDB and **is not encrypted**. Do not store passwords, keys or other credentials. SENTINEL refuses text that looks like a credential. It makes no network request after loading and never scans networks or third parties.

## Risk scoring

`score = likelihood × impact` (integers 1–5 each, so 1–25).

| Score | Level |
|---|---|
| 1–4 | Low |
| 5–9 | Medium |
| 10–14 | High |
| 15–25 | Critical |

Closed risks are excluded from the matrix and the “active risks” counts.

## Linked records

- Deleting an **asset** removes it from the risks and incidents that referenced it (they are kept).
- Deleting a **risk** deletes its remediation tasks and removes it from incidents. The confirmation dialog states the counts first.
- Every multi-record change is written in **one IndexedDB transaction**: it is applied entirely or not at all.

## Run it

Requirements: Node.js ≥ 20. There are no runtime dependencies, so the app is plain static files.

```bash
npm start                      # http://127.0.0.1:4173/  (local server with production-like security headers)
```

To deploy, publish `index.html`, `manifest.webmanifest`, `sw.js`, `css/`, `js/` and `icons/` on any static HTTPS host. GitHub Pages is free. See [SECURITY.md](SECURITY.md) for the headers to configure when the host allows it.

## Quality checks

```bash
npm ci                         # dev tools only: axe-core, eslint + security plugins (local, no global install)
npm run gate                   # static Quality Gate (27 checks)
npm test                       # unit tests (node:test)
npm run test:e2e               # end-to-end tests in Chromium (Playwright must be available)
npx eslint .                   # static analysis incl. eslint-plugin-security and no-unsanitized
```

The current results are in [docs/EVIDENCE.md](docs/EVIDENCE.md).

## Project layout

```
index.html              app shell (strict CSP meta, SVG sprite, no inline script/style)
css/app.css             design system: tokens, light/dark, responsive, print, reduced motion
js/model.js             schemas, validation, credential detection, scoring, derived summary (pure)
js/backup.js            versioned export + strict side-effect-free restore validation (pure)
js/integrity.js         cascade/unlink rules for linked records (pure)
js/db.js / store.js     IndexedDB adapter (atomic transactions) and app store
js/i18n.js              FR/EN dictionaries (identical keys, unit-tested)
js/ui/*.js              screens, forms (native <dialog>), shared components, data & settings
sw.js                   versioned offline cache
scripts/                local server, Quality Gate, icon generator
tests/unit, tests/e2e   unit and browser tests
docs/                   architecture, workflow traceability, evidence, challenge log
evidence/               raw reports: axe, Lighthouse, ZAP, ESLint, npm audit, screenshots, PDF
```

**Versions:** 1.0.4 = challenge reference (`a313e20`, [final report](docs/FINAL_REPORT.md), `evidence/archive/1.0.4/`) · 1.0.5 = post-user-acceptance, live ([report](docs/REPORT_1.0.5.md), `evidence/1.0.5/`)

More: [ARCHITECTURE](docs/ARCHITECTURE.md) · [SECURITY](SECURITY.md) · [Release notes](RELEASE_NOTES.md) · [Workflow traceability](docs/WORKFLOW_TRACEABILITY.md) · [Challenge log](docs/CHALLENGE_LOG.md)

## Limits (stated, not hidden)

- No synchronisation between devices. Each browser keeps its own data, so use backup/restore to move it.
- No encryption at rest. Anyone with access to the device and browser profile can read the data.
- Tested on Chromium and WebKit (CI) and with mobile device emulation. **Not tested on a physical iPhone/Android device.**
- Hosted on GitHub Pages, which cannot send security headers (CSP header, frame-ancestors, nosniff). The CSP is applied through `<meta>`, and the app refuses to render inside a frame. See SECURITY.md.
- No licence has been chosen yet (`UNLICENSED`). The owner decides.
