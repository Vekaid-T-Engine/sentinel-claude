# Architecture — SENTINEL 1.0.1

## Decisions (reversible unless noted)

| Decision | Choice | Why | Alternatives rejected |
|---|---|---|---|
| Product profile | Offline-first PWA, no backend (workflow ch. 33, 89) | Brief: no account, no external API, zero cost, small-business users on phones | SaaS (needs auth, hosting, cost), native app (store fees, separate codebase) |
| Stack | Vanilla ES modules, no framework, no build step | No runtime dependencies (supply-chain surface ≈ 0), CSP `script-src 'self'` without hashes, instant start, easy audit | React/Vite (dependencies, build) |
| Storage | IndexedDB, one store per collection, atomic multi-store transactions | Durable, structured, transactional; `localStorage` only for UI preferences | localStorage for data (no transactions, 5 MB limit) |
| Rendering | Tiny `h()` DOM builder writing text nodes only | XSS by construction; no template parser | innerHTML templates + sanitiser |
| Dialogs | Native `<dialog>` + `showModal()` | Built-in inert background, Escape, top layer; an explicit Tab cycle was added | Custom modal |
| i18n | Two flat dictionaries, identical keys (unit-tested), plural `one|many` | 2 languages, no library needed | ICU/i18next |
| Identity | Own identity: warm paper + ink + one indigo signal colour; a radar/lens mark; severity colours always paired with words | Calm and trustworthy, readable when printed; not copying VEKAID's monochrome DA (ch. 49) | Generic blue dashboard look |
| Routing | Hash routes `#/assets`… with query filters (`#/risks?l=4&i=4`, `#/tasks?status=overdue`) | Works on any static host and offline; deep links | History API (needs host rewrites) |
| Offline | Service worker that precaches the shell (versioned cache) | Required by acceptance; the Quality Gate checks the precache list against the shipped files | Workbox (dependency) |

## Modules

```
app.js ──► ui/views.js ─┬─► ui/forms.js ──► store.js ─┬─► db.js (IndexedDB)
        ├─► ui/data.js ─┤                             ├─► integrity.js (pure)
        └─► prefs.js    └─► ui/components.js          ├─► model.js (pure)
                                                      └─► sample.js
backup.js (pure) ◄── ui/data.js        i18n.js / dom.js used everywhere
```

- **Pure core** (`model.js`, `backup.js`, `integrity.js`, `i18n.js`, `sample.js`) runs unchanged in Node, so it is covered by unit tests.
- **store.js** holds an in-memory mirror. Each mutation goes through `db.mutate(plan)`, which in **one readwrite transaction** reads the current records, runs the pure plan (validation, cascade) and writes the result. A plan that throws aborts everything. The mirror is replaced by the committed data, other tabs are told via BroadcastChannel, and the view re-renders. Focus and scroll are restored using stable `data-key` attributes.

## Data model (schema version 1)

| Collection | Fields (besides `id` UUID, `createdAt`, `updatedAt`, optional `sample`) |
|---|---|
| assets | name*, type, criticality, owner, notes |
| risks | title*, description, likelihood* 1–5, impact* 1–5, status, treatment, owner, assetIds[] |
| incidents | title*, occurredOn* (YYYY-MM-DD), severity, status, description, actions, assetIds[], riskIds[] |
| tasks | title*, riskId* (must exist), status, dueDate, owner, notes |

Score and level are **derived**, never stored. Backups: `{ app: "sentinel", schemaVersion: 1, exportedAt, data: { assets, risks, incidents, tasks } }`. Future versions add a migration step in `backup.js#migrate` and an `onupgradeneeded` step in `db.js`, each covered by a test. A file from a *newer* version is refused.

## Performance budget (measured, see EVIDENCE)

Raw JS ≤ 125 kB (raised from 120 kB in 1.0.1, decision D7), CSS ≤ 40 kB, HTML ≤ 16 kB, icons ≤ 120 kB, all enforced by the Quality Gate. `modulepreload` keeps the module graph flat. About 61 KiB is transferred with gzip.
