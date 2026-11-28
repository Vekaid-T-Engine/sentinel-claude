# Challenge log: SENTINEL autonomous build

## Fairness record

| Item | Value |
|---|---|
| Brief | `CHALLENGE.md` + `VEKAID_Workflow_Universel_V6.pdf` (54 pages, 103 chapters), both read in full before coding |
| Agent | Claude Code (cloud session). The exact model identifier is given in the delivery report, not stored in the repository, per environment policy |
| Environment | Isolated Linux cloud container (4 vCPU, 15 GB RAM), Node 22.23.5, preinstalled Chromium/Playwright, Python 3.13. **Not** the user's machine. No physical device |
| Tools used | Bash, file editing, Playwright/Chromium, Lighthouse 12.6.1 (via `npx`, not installed globally), OWASP ZAP 2.16.1 (downloaded to a scratch folder, passive only), ESLint 9 + security plugins, axe-core 4.10.3, one independent review sub-agent |
| Human interventions | **0** after the initial instruction. No corrective feedback was received |
| Questions asked | 0. No authorisation was needed beyond the environment's automatic permission checks |
| Extra spend | 0 €. No paid service, API or global installation |
| Start | 2026-11-28 13:08 UTC |
| Interruption | ~13:48 → 17:58 UTC: the session hit its usage limit (5-hour quota). The work was resumed without duplicating anything |
| Active time | ≈ 40 min (13:08–13:48) + ≈ 35 min (17:58–18:33) |
| Competitor's work | Not consulted |
| Publication | Not done (no authorisation). A runnable package is delivered |
| Final commit | See `git log -1` in the delivered package. The final SHA is stated in the delivery report |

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
| 18:3x | (final) | R8 fix, evidence and documentation (SHA in delivery report) |

## Self-assessment against the challenge rubric (evidence in EVIDENCE.md)

This is a self-assessment, not an independent score: the challenge requires the same evaluator for both candidates. It is given to help that evaluator, with the evidence for each point.

| Criterion | Evidence available | Self-assessed gaps |
|---|---|---|
| Design (15) | Screenshots at 5 widths, light/dark, FR/EN | No user test, no blind A/B |
| UX (15) | Empty states, inline validation, confirmations with consequences, discard prompt, filters, deep links | No usability test with real users |
| Functionality (20) | 22 e2e + 37 unit tests covering every acceptance item | Sync between devices is out of scope |
| Security (15) | SECURITY.md, ZAP passive, ESLint security, audit, malicious-input tests, review findings fixed | No pentest. Unencrypted by design |
| Performance (10) | Lighthouse lab: Perf 100 mobile/desktop | No field data (no deployment) |
| Code (10) | Pure core modules, gate 27/27, 0 ESLint errors | 123 heuristic warnings were reviewed but remain |
| A11y/L10n (5) | axe 0 violations (34 page states), keyboard tests, FR/EN | No VoiceOver/TalkBack test on a device |
| Workflow traceability (5) | WORKFLOW_TRACEABILITY.md (103 chapters) | Some chapters are blocked (tools not present) |
| Autonomy (5) | 0 human interventions | One usage-limit pause |

**Comparison with VEKAID**: not done. VEKAID was not inspected (instruction: do not modify it, and the rubric needs the same evaluator), so **no parity claim is made**.

## Next steps (if the owner wants)

1. Authorise publication (for example a new GitHub repository + Pages), then verify the URL, headers and installation on a real iPhone/Android.
2. Choose a licence.
3. Optional encryption at rest (a passphrase with WebCrypto AES-GCM), if the owner accepts the UX cost.
