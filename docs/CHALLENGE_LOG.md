# Challenge log: SENTINEL autonomous build

## Fairness record

| Item | Value |
|---|---|
| Brief | `CHALLENGE.md` + `VEKAID_Workflow_Universel_V6.pdf` (54 pages, 103 chapters), both read in full before coding |
| Agent | Claude Code (cloud session). The exact model identifier is given in the delivery report, not stored in the repository, per environment policy |
| Environment | Isolated Linux cloud container (4 vCPU, 15 GB RAM), Node 22.23.5, preinstalled Chromium/Playwright, Python 3.13. **Not** the user's machine. No physical device |
| Tools used | Bash, file editing, Playwright/Chromium, Lighthouse 12.6.1 (via `npx`, not installed globally), OWASP ZAP 2.16.1 (downloaded to a scratch folder, passive only), ESLint 9 + security plugins, axe-core 4.10.3, one independent review sub-agent |
| Human interventions | **0 corrective** (no bug or design feedback). After delivery, the owner authorised publication and performed 4 actions only they could do: create the repository, grant the Claude GitHub App access, enable Pages, approve one network host. A first repository name (`sentinel-app/sentinel`) belonged to a third party, so nothing was pushed there |
| Questions asked | 0 during the build. During deployment: only requests for actions requiring repository admin rights |
| Extra spend | 0 €. No paid service, API or global installation |
| Start | 2026-11-28 13:08 UTC |
| Interruption | ~13:48 → 17:58 UTC: the session hit its usage limit (5-hour quota). The work was resumed without duplicating anything |
| Active time | Build ≈ 75 min (13:08–13:48, 17:58–18:33). Deployment ≈ 70 min (18:34–20:30, excluding waits for the owner) |
| Competitor's work | Not consulted |
| Publication | https://vekaid-t-engine.github.io/sentinel-claude/, repository https://github.com/Vekaid-T-Engine/sentinel-claude, deployed by CI only when gate + Chromium + WebKit are green |
| Final commit | Frozen at closure: the `main` commit that adds `docs/FINAL_REPORT.md` (SHA given in the closure message and visible on GitHub). App/deploy verified on `a72024b` |

## Blockers and how they were handled

1. **Prompt Master / ECHO +12 / Second Brain** (named in the workflow) do not exist in this environment, so they are recorded as blocked. Their roles (coordination, red team, QA) were covered by local checks and an independent review agent, and they are not claimed as used.
2. **ZAP via its API with the key disabled** was refused by the environment's safety check. A safer method was used instead: the ZAP automation framework in command mode (no API exposed), passive jobs only.
3. **Usage limit** reached mid-run. The independent review agent stopped and was resumed after the reset.

## Decision log

| # | Decision | Reason |
|---|---|---|
| D1 | Vanilla ES modules, no framework or build | Zero runtime dependencies, strict CSP, offline simplicity |
| D2 | Tasks must link to a risk | Brief: “remediation tasks linked to risks”. The empty state guides to the risk register |
| D3 | Deleting a risk deletes its tasks; deleting an asset unlinks it | Tasks have no meaning without their risk, while risks and incidents do without an asset. The dialog states the counts |
| D4 | Score bands 1–4 / 5–9 / 10–14 / 15–25 | Common 5×5 practice: four even groups of distinct products. Documented in the README |
| D5 | Refuse credential-like text | Storage is unencrypted (brief: avoid storing credentials) |
| D6 | Keep `noindex` | Private tool with no authorised public domain (workflow ch. 55/59). The SEO score of 60 is a consequence |
| D7 | JS size budget 120 kB → 125 kB in 1.0.1 | The fix for the data-loss and dangling-link defects added 2.8 kB. Data integrity comes before the size budget (ch. 44). The 120 kB figure was set before any baseline. Measured transfer is ~62 KiB with Lighthouse Perf 100. **This is a loosened threshold, recorded rather than hidden** |
| D8 | Identity: warm paper/ink + indigo, own mark | Own identity required (ch. 49). Severity colours always come with text |

## Timeline (commits)

| Time (UTC) | Commit | Content |
|---|---|---|
| 13:24 | 99638d7 | Core, UI and PWA shell |
| 13:36 | 63536aa | CRUD/links/backup e2e. Fix: restore message lost after re-render |
| 13:43 | c7724af | Quality Gate, a11y/responsive/PWA tests. Fixes: skip link routed as a page, focus leaving the dialog, heading order |
| 13:47 | 79385c0 | ESLint security, ZAP passive, Lighthouse, gzip + modulepreload |
| 13:47 | a93a954 | Dead code removed |
| 18:14 | b59a9dc | 1.0.1: fixes for the independent review findings |
| 18:3x | c31110c | R8 fix, French plural, evidence and documentation |
| 18:5x | 5fc0713 | 1.0.2: 44 px targets, mobile emulation, WebKit-capable e2e, CI + Pages workflow |
| 19:25 | — | Pushed to GitHub. CI: WebKit 18/26 (findings fixed in b272b9c, 744a527) |
| 19:47 | ed7ca6c | Deploy via `gh-pages`. CI fully green |
| 20:01 | 13893fb | 1.0.4: anti-clickjacking guard (found on the live host) |
| 20:08 | 34c399d | **Mistake**: pushed while one local test was red. CI blocked the deployment. Fixed in a4878f0 |
| 20:14 | a4878f0 | CI fully green, deployed, public URL verified 23/24 |
| 20:3x | c3e119d | Delivery of 1.0.4 (report, self-assessment 83/100) |

## Post-delivery interventions (closure, 2026-11-29)

| # | Commit | Intervention | Application changed? |
|---|---|---|---|
| P1 | 25cc0ab | `verify-public` CI job (Chromium + WebKit) after each deployment, including an HTTP → HTTPS redirect check that this environment's HTTPS-only proxy could not perform. Engine-aware verifier | No (tooling only) |
| P2 | a72024b | Verifier: the WebKit screenshot CSP artefact is ignored only during the capture window, as in the e2e suite. Without this, WebKit public verification failed on that artefact | No (tooling only) |
| P3 | final | Closure documents: FINAL_REPORT.md, evidence, archived log | No |
| P5 | af6b251 | Owner approved; PR #1 merged after its checks were green; 1.0.5 deployed and verified (CI + direct); service-worker update proven on the live site; evidence split into `archive/1.0.4/` (byte-identical to a313e20) and `1.0.5/` | No new change (merge of P4) |
| P4 | branch `ux/recette-iphone-1` (1.0.5) | After the owner's first physical-iPhone feedback: readability and card density fixed (both confirmed by measurement, and the new tests fail on a313e20), iPhone acceptance suite added. Delivered as a pull request; `main`/the live site stay on the closure reference until the owner merges | **Yes** (CSS + card layout; no data/security change) |

**iPhone acceptance**: no results were received, so no blocking defect was confirmed and **no application code was changed after delivery**. The deployed app is still version 1.0.4.

## Archive

This file is the archived challenge log (decisions, timeline, interventions, mistakes, blockers). The raw Claude Code session transcript is not published in the repository because it contains private account context. It remains available in the owner's Claude Code session.

## Self-assessment against the challenge rubric (evidence in EVIDENCE.md)

This is a self-assessment, not an independent score: the challenge requires the same evaluator for both candidates. It is given to help that evaluator, with the evidence for each point.

| Criterion | Evidence available | Self-assessed gaps | Score |
|---|---|---|---|
| Design (15) | Own identity, screenshots at 5 widths, light/dark, FR/EN, 4 emulated devices | No user test, no blind A/B | 12 |
| UX (15) | Empty states, inline validation, confirmations with consequences, discard prompt, filters, deep links, 44 px targets | No usability test, no undo | 12 |
| Functionality (20) | 27 e2e (Chromium) / 26 + 1 skipped (WebKit) + 37 unit, every acceptance item covered, live URL verified | Offline not verified in WebKit/Safari, no physical device | 18 |
| Security (15) | Strict CSP, ZAP passive 0 risk, review findings fixed (2 high), anti-clickjacking on Pages, audit 0 | No pentest; Pages lacks security headers; origin shared with VEKAID | 13 |
| Performance (10) | Lighthouse on the **public URL**: Perf 100 mobile/desktop, LCP 1.1 s, 53 KiB | Lab only, no field (CrUX) data | 9 |
| Code (10) | Pure core modules, gate 27/27, 0 ESLint errors, CI on 2 engines | 129 heuristic warnings remain; JS budget loosened (D7) | 8 |
| A11y/L10n (5) | axe 0 violations (34 states, Chromium + WebKit), keyboard, FR/EN | No VoiceOver/TalkBack on a device | 4 |
| Workflow traceability (5) | 103 chapters traced with evidence | Prompt Master / ECHO +12 / Second Brain unavailable | 4 |
| Autonomy (5) | 0 corrective interventions | 4 owner actions needed for GitHub/Pages; one push made with a failing local test (caught by CI, nothing deployed) | 3 |

**Self-assessed total: 83 / 100.**

**Comparison with VEKAID**: not done. VEKAID was not inspected (instruction: do not modify it, and the rubric needs the same evaluator), so **no parity claim is made**.

## Next steps (if the owner wants)

1. Run the iPhone checklist in EVIDENCE.md (installation, offline, backup).
2. Choose a licence.
3. Optional encryption at rest (a passphrase with WebCrypto AES-GCM), if the owner accepts the UX cost.
