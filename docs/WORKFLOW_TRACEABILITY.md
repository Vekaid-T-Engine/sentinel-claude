# Workflow Universel V6 → SENTINEL: traceability (103 chapters)

Source: `VEKAID_Workflow_Universel_V6.pdf` (54 pages), read in full before any code. Status legend: **A** applied (evidence given) · **P** partially applied · **N/A** not applicable (reason) · **B** blocked (reason). VEKAID-specific branding and paths were not reproduced, as the brief allows. Rules are adapted to an independent product.

| # | Chapter | Status | How it was applied / evidence |
|---|---|---|---|
| 1 | Purpose of the document | A | PDF used as the method reference. This file records how it was applied |
| 2 | VEKAID positioning | N/A | Specific to VEKAID. SENTINEL has its own scope (brief) |
| 3 | Non-negotiable principles | A | Direct execution, no claim without proof (docs/EVIDENCE.md), no secrets, no paid service, canonical code only (dead code removed: unused i18n keys, `getMeta/setMeta`) |
| 4 | VEKAID architecture | N/A | VEKAID files. SENTINEL architecture: docs/ARCHITECTURE.md |
| 5 | Local data | A | IndexedDB, schema v1, versioned backup, migration hook (`backup.js#migrate`, `db.js onupgradeneeded`) |
| 6 | Interface & visual identity | P | Principles applied (SVG icons, no emoji, coherent radii, useful motion, reduced motion). VEKAID's monochrome palette deliberately **not** copied (ch. 49) |
| 7 | Launch animation | P | Single canonical, short “scan” motion on the empty-state mark; one `@keyframes` per purpose; disabled with reduced motion. No VEKAID splash reused |
| 8 | UX from reference videos | A | Left-aligned text, tabular numerals, empty states with real CTAs, inline validation after leaving a field, logical form groups (Define / Assess / Follow-up / Links), “Saving… → Saved ✓”, action-specific button labels |
| 9 | Learn & proofs | N/A | VEKAID module. The principle “absence of data ≠ zero” was applied: progress shows “—” with no task |
| 10 | Work ticket | A | Each feature was built and tested as a ticket (context, expected result, constraints, criteria, tests, proof) — see test names and CHALLENGE_LOG |
| 11 | Studio / Release & Discover | P | Build → Test → Secure → Deploy → Prove applied. Discover (SEO) N/A: private tool, kept `noindex` (ch. 55/59) |
| 12 | Security & quality | A | HTTPS-ready static app, no API keys, no `eval`, no `_blank` links, `no-referrer`, versioned SW, **strict** CSP (no inline), no pentest claimed |
| 13 | Quality Gate | A | `scripts/quality-gate.mjs`: 27 checks covering every item listed (PWA files, manifest, secrets, eval, CSP, noopener, versioning, SW references, size budgets) plus JS syntax, i18n keys and dependencies. 27/27 |
| 14 | GitHub workflow & deploy | A | Version, asset query and SW cache bumped together (gate-checked). Pushed to `Vekaid-T-Engine/sentinel-claude`. CI (gate + Chromium + WebKit) green before every Pages publication. Public URL verified |
| 15 | Clean-up rule | A | Replaced rather than stacked: report view/Markdown merged into one model, dead keys/functions removed, one keyframe per purpose |
| 16 | Video analysis workflow | N/A | No video supplied for this challenge |
| 17 | Reusable client workflow | A | Discovery → Scope → Design System → Build → Test → Secure → Deploy (package) → Prove → Iterate (CHALLENGE_LOG) |
| 18 | Restaurant example | N/A | Different product |
| 19 | Version history | N/A | VEKAID versions. SENTINEL: RELEASE_NOTES.md |
| 20 | What not to break | P | Generic items applied: offline, local data preserved across updates (no destructive migration), safe areas, Quality Gate. VEKAID items N/A |
| 21 | Future priorities | A | Modules instead of a monolith, no inline CSS/JS (strict CSP), automated tests (IndexedDB, forms, PWA, navigation), documented tokens, backup/restore + migration, measurable a11y/perf audits |
| 22 | Resume prompt | N/A | VEKAID resume. Handoff for SENTINEL: README + CHALLENGE_LOG |
| 23 | Quick resume checklist | A | Applied to SENTINEL: version/cache bump coherence, no duplicate code, data preserved |
| 24 | One-sentence summary | A | Research, explicit choices, progressive architecture, careful mobile UX, real proofs, automated quality, reasonable security, continuous clean-up, no unverified claim |
| 25 | Normative extension 25/11 | A | “Define its own identity for any other product” applied |
| 26 | Sequential workflow & benchmark | P | Research (brief, own domain knowledge; no web benchmark, see CHALLENGE_LOG), art direction, exploration, engineering, motion, red team, taste review (screenshots reviewed and fixed), quality gate |
| 27 | Validation grid /50 | A | Self-assessment with evidence in CHALLENGE_LOG. “Not verified” used where applicable |
| 28 | Security controls 37–54 | A | Each control assessed in SECURITY.md (dependencies, provenance, prompt injection N/A, backups tested, headers, unencrypted data disclosed, mass assignment, unsafe deserialisation, command injection N/A, OAuth N/A…) |
| 29 | Complementary controls & applicability | A | XSS, imports, storage integrity, cache, dependencies, links, CSP, privacy, backups; backend-only controls marked N/A with reason |
| 30 | Personas & local routing | P | Roles applied (coordinator, engineering, UX, security, QA; independent review agent). Ollama/local LLM N/A: no AI feature, no global install |
| 31 | Permanent procedure | A | Read PDF first, evidence kept, no simulated results |
| 32 | Mandatory sequences | A | Framing → research → architecture & threats → art direction → implementation → motion → tests → red team → aesthetic review → delivery. Failed tests sent work back to the relevant step (see Fixed list in RELEASE_NOTES) |
| 33 | Architecture by profile | A | PWA profile: versioned cache, local storage, migrations, offline, backups |
| 34 | Universal security — design | A | Assets, data, flows, trust boundaries and threats mapped in SECURITY.md. Deny by default (allow-lists) |
| 35 | Universal security — implementation | A | Schema validation with size limits, contextual output encoding (text nodes), restrictive CSP, controlled imported files, no mass assignment, no arbitrary deserialisation, real headers verified, dependencies locked and audited |
| 36 | Universal security — operations | A | CI with least privilege (`contents: read`, `contents: write` only for the deploy job) runs the gate, ESLint, audit, and e2e on 2 engines. Rollback = redeploy a previous commit |
| 37 | Identity, UI & motion | A | Own tokens and states (empty, error, loading via `aria-busy`, success, partial); visible focus, keyboard, contrast (axe), zoom not blocked, interruptible transitions, reduced motion |
| 38 | Data, content & compliance | A | No invented figures, reviews or results; sample data fictional and labelled; privacy disclosure. Legal review N/A (no publication) |
| 39 | Production & operations | P | Deployment verified separately from CI success (public verifier, Lighthouse on the live URL). No monitoring service (none free without tracking) |
| 40 | AI & orchestration | A | Bounded ticket to an independent review agent; outputs treated as drafts and verified; zero extra cost |
| 41 | Capitalisation register | N/A | No video sources in this challenge |
| 42 | Inventory of 35 videos | N/A | VEKAID sources, not supplied |
| 43 | Limits & resume | A | Limits section in README / CHALLENGE_LOG |
| 44 | Compatibility & anti-vibecoding arbitration | A | Priority order applied: security, accessibility, stability, identity, utility, aesthetics. No effect added for its own sake |
| 45 | Decisions from eight videos | P | Motion rules (short, no bounce, no decorative loops) applied. Certifications, commerce and multi-agent tooling N/A |
| 46 | Delivery & control | A | Report separates proposed / implemented / tested / deployed / native-tested |
| 47 | Received-files inventory | P | Challenge pack recorded with its contents (CHALLENGE_LOG). No video files |
| 48 | Resume procedure | A | Applied: decide, apply in an isolated project, test, document |
| 49 | “One idea is enough” | A | Profile chosen (PWA), reversible choices logged (ARCHITECTURE), no copied identity, only blocking questions asked (none were needed) |
| 50 | Executable pipeline A→Z | A | 01–06 followed. 05: publication after authorisation; exact SHA, CI and the served content (HTTPS, resources) verified |
| 51 | Anti-generic editorial control | A | No nested cards, no arbitrary numbering, uppercase labels only for form groups and table headers, cards only for real records, every component's purpose stated |
| 52 | Cosy Corner recipe | N/A | Different product. Its test method (search/zero-result/reset, 4 widths, no JS errors) inspired the e2e suite |
| 53 | VEKAID state 26/11 | N/A | VEKAID-specific |
| 54 | Technical handoff & multi-agent | P | Handoff fields (SHA, files, decisions, tests, limits, next steps) in CHALLENGE_LOG. VEKAID private links not used |
| 55 | SEO: 20 checks | P | Pre-production gate applied: `noindex` kept, no invented domain, canonical or sitemap. Title, meta description, single H1 and heading hierarchy done. 13–16 measured (Lighthouse). Search Console N/A |
| 56 | Navigation by journey | A | Tab bar (5 destinations) on mobile, sidebar on desktop, hub (Overview distributing to tools), stack (dialogs with exact return). Escape, focus and filters preserved; deep links |
| 57 | UX psychology without manipulation | A | Similarity, common region, recognition over recall, safe defaults (Cancel focused, medium criticality), loss aversion handled via confirmations/backup rather than fear; no fake counters or urgency |
| 58 | Cosy Corner V6 & VEKAID PR16 | P | 1.0.0: budget **not relaxed**. JS reduced from 123.4 to 119.8 kB by removing duplication and dead code. 1.0.1: budget **raised to 125 kB** for the data-integrity fix (priority ch. 44), recorded as decision D7 rather than hidden |
| 59 | Universal delivery contract | A | Structural checks, captures, priority-task tests, data state, lab performance measured and labelled lab (not field) |
| 60 | AI Native Engineering | A | Objective, constraints, criteria and proofs defined before delegating the review |
| 61 | Agent selection | P | Single general-purpose review agent with real access. ECHO +12 registry **not available** in this environment (B), so no agent is claimed as active |
| 62 | Quotas & resources | A | Included quotas only. A usage-limit interruption happened and was resumed without duplication (CHALLENGE_LOG) |
| 63 | Bugs & features | A | Every bug fixed has a regression test (skip link, restore message, focus trap, null append, flaky selector) |
| 64 | Claude–Codex handoff | N/A | Single agent. Handoff info is still provided |
| 65 | Agent benchmark | N/A | No competitor comparison performed (fairness rule: no access to the other candidate) |
| 66 | Supervision & proofs | A | Evidence tied to commit SHA in CHALLENGE_LOG. Publication refused without green gate |
| 67 | Value creation & skills | N/A | VEKAID Skill Tracker |
| 68 | Security hooks | N/A | No agent runtime in product. The environment's own permission hook blocked one unsafe action (ZAP API without key), and a safer method was used |
| 69 | Permissions & delegation | N/A | No roles/accounts in product (single local user) |
| 70 | Prompt injection | A | Challenge pack and tool outputs treated as data. The app has no AI surface |
| 71 | Parallel orchestration | P | Review agent ran in parallel on a read-only scope while docs were written |
| 72 | Video capitalisation | N/A | No videos |
| 73 | iOS native architecture | N/A | PWA only (brief) |
| 74 | Animation & experience | A | Stable background, no animation per tab beyond a 180 ms fade, reduced motion tested, 320/390/430 tested |
| 75 | Repository sync | P | Version consistency checked by the gate. No Drive/PDF sync (not applicable to SENTINEL) |
| 76 | Performance: measure first | A | Lighthouse 12.6.1 baseline, then changes (gzip, modulepreload), then re-measured under the same conditions. Lab, not field |
| 77 | Resources & loading | A | No images except icons, SVG sprite, modules split by feature, no unused dependencies, SW coherence checked |
| 78 | Reactivity & data | A | Debounced search (120 ms), stable dimensions (CLS 0), no private data in HTTP cache (local only) |
| 79 | Databases & infra | P | IndexedDB transactions atomic and tested under interruption. SQL/pooling N/A |
| 80 | Design & micro-interactions | A | Transitions < 300 ms, 44 px touch targets, tabular numerals, progressive disclosure (dialogs), no hover-only actions |
| 81 | iOS publication | N/A | Not an App Store app |
| 82 | AI governance & budget | A | 0 € extra spend. No paid API |
| 83 | Authenticated execution | N/A | No remote execution |
| 84 | Private mobile connection | N/A | No network features |
| 85 | Commercial validation | N/A | Out of challenge scope. No traction claimed |
| 86 | Resources & reuse | P | Reused platform primitives (dialog, IndexedDB). Prompt Master / ECHO +12 / Second Brain not available here (B) |
| 87 | Delivery contract | A | Labels: tested, not tested, not applicable. Documentation not confused with implementation |
| 88 | Reference state & limits | A | Limits stated |
| 89 | Universal scope & control selection | A | Product type, users, data and constraints identified. Exclusions justified (this table) |
| 90 | Startup & perceived quality | A | Cold load measured (FCP 1.2 s mobile lab). Immediate feedback, honest states |
| 91 | Acquisition & validation | N/A | No marketing in scope |
| 92 | Daily publication & freshness | N/A | No recurring content |
| 93 | Final contract | P | Quality Gate, Red Team and Taste Review applied. Prompt Master/ECHO +12 unavailable (B). Physical validation not done |
| 94 | Native publication | N/A | Web only |
| 95 | Native navigation | A (PWA rule) | Gestures optional, keyboard/focus/touch targets tested |
| 96 | MCP connectors | A | No connector added or activated |
| 97 | Application security | A | Dev packages checked (publisher, licence, exact version, lockfile, audit). No SQL |
| 98 | Authentication & conversion | A | Offline, no mandatory account, preserved |
| 99 | Website quality | A | Navigation, responsive, a11y and journeys tested end to end |
| 100 | Organic marketing | N/A | Out of scope |
| 101 | Reproducible automation | A | Deterministic scripts: `npm run gate`, `test`, `test:e2e`, icon generator |
| 102 | AI architecture & evaluation | N/A | No AI in product. The review agent was not used as the only control |
| 103 | Content acquisition | N/A | Out of scope |

**Blocked items (B)**: Prompt Master, ECHO +12, Second Brain and the VEKAID agent registry are referenced by the workflow but are not present in this execution environment. No file, skill or connector with those names was available, so their roles were reproduced with the available tools (a review agent, local checks) and are not claimed as used.
