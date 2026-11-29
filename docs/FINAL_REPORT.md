# SENTINEL — Final report (Claude candidate, challenge closure)

> **Version scope: 1.0.4, challenge reference, commit `a313e20`.** This report is kept as written at closure. Its `evidence/…` paths refer to the frozen copy in **`evidence/archive/1.0.4/`**. The later post-acceptance version 1.0.5 (now live) is documented separately in [REPORT_1.0.5.md](REPORT_1.0.5.md).

Closed on 2026-11-29. This report consolidates results; details and raw outputs are in [EVIDENCE.md](EVIDENCE.md), [CHALLENGE_LOG.md](CHALLENGE_LOG.md) (archived log), [WORKFLOW_TRACEABILITY.md](WORKFLOW_TRACEABILITY.md) and `evidence/`.

## Deliverables

| Item | Location |
|---|---|
| Public app | https://vekaid-t-engine.github.io/sentinel-claude/ (version 1.0.4) |
| Source + full Git history | https://github.com/Vekaid-T-Engine/sentinel-claude (`main`) |
| ZIP of any commit | `https://github.com/Vekaid-T-Engine/sentinel-claude/archive/<sha>.zip` (the frozen SHA is in the closure message) |
| Licence | UNLICENSED (owner's decision pending) |

Session limits encountered: GitHub releases and tag pushes are refused for this session type, so the ZIP is GitHub's automatic commit archive.

## Validation status

| Stage | Status | Proof |
|---|---|---|
| Implemented | ✅ every feature in the brief | README, tests |
| Unit tests | ✅ 37/37 | `evidence/unit-tests.txt` |
| Quality Gate | ✅ 27/27 | `evidence/quality-gate.txt` |
| E2E Chromium | ✅ 27/27 (local + CI) | `evidence/e2e-tests.txt`, `evidence/ci/e2e-chromium-run46282114720.txt` |
| E2E WebKit | ✅ 26/27 + 1 skipped (CI) | `evidence/ci/e2e-webkit-run46282114720.txt` |
| Mobile | ✅ **emulation only** (iPhone SE, iPhone 13, Pixel 7, iPad Mini) | `tests/e2e/mobile.test.cjs` |
| Accessibility | ✅ axe-core 0 violations, 34 page states, Chromium + WebKit | `evidence/axe-report.json` |
| Security | ✅ ZAP passive 0 risk alerts · npm audit 0 · ESLint 0 errors (129 heuristic warnings triaged) · independent review: 8 findings fixed with tests · anti-clickjacking on Pages | SECURITY.md, `evidence/zap/`, `evidence/eslint.txt` |
| Deployment | ✅ public URL verified: Chromium 24/24, WebKit 23/24 (1 skipped), 0 failed | `evidence/ci/verify-public-*-run46282114720.txt`, `evidence/deployment-final/` |
| HTTP → HTTPS | ✅ `301` → HTTPS, measured from GitHub Actions | same files |
| Performance (lab) | ✅ Lighthouse on the public URL: Perf/A11y/BP 100, LCP 1.1 s mobile, CLS 0, 53 KiB | `evidence/deployment/lighthouse/` |
| Physical iPhone | ❌ **not validated: results not received** | EVIDENCE.md checklist |
| Field performance (CrUX) | ❌ not available | — |

## Limitations (stated, not hidden)

1. No physical-device validation. Offline in WebKit/Safari is not verified (unsupported by Playwright WebKit on Linux; the iPhone results were not received).
2. Data is not encrypted at rest (by design, disclosed in the app). Credential-like text is refused.
3. GitHub Pages sends no CSP header, frame-ancestors or nosniff. Compensated by a `<meta>` CSP and a frame guard.
4. The origin `vekaid-t-engine.github.io` is shared with other Pages sites of the account (VEKAID included), so storage is isolated by name, not by origin.
5. No pentest, no field data, no user testing. Lab measurements only.
6. The JS size budget was raised from 120 to 125 kB for a data-integrity fix (decision D7).
7. The workflow's Prompt Master / ECHO +12 / Second Brain were not available in this environment.

## Human interventions

- **Corrective: 0.** No bug, design or code feedback was given.
- **Required actions** (only the owner could do them): authorise publication; create the repository (`Vekaid-T-Engine/sentinel-claude`); grant the Claude GitHub App access; enable GitHub Pages; approve one network host.
- A first repository name supplied (`sentinel-app/sentinel`) belonged to a third party, so nothing was pushed there.
- **Post-delivery**: tooling-only changes (public verification job, verifier fix). No application change after 1.0.4.

## Mistakes and incidents (recorded)

- One push made while a local test was failing (commit 34c399d). CI blocked the deployment, and it was fixed in a4878f0.
- Initial unmeasured JS budget (see D7).
- A usage-limit interruption (≈4 h) during the build. The work was resumed without duplication.

## Self-assessment (official rubric): 83/100, distinct from the independent evaluation

| Design | UX | Functionality | Security | Performance | Code | A11y/L10n | Traceability | Autonomy | **Total** |
|---|---|---|---|---|---|---|---|---|---|
| 12/15 | 12/15 | 18/20 | 13/15 | 9/10 | 8/10 | 4/5 | 4/5 | 3/5 | **83/100** |

The reasoning per criterion is in CHALLENGE_LOG.md. This is the candidate's own assessment. It is **not** the independent comparative evaluation required by the challenge, and no parity with VEKAID or with the other candidate is claimed.

## Closure statement

The Claude candidacy for the SENTINEL Autonomous Build Challenge is **closed** and ready for the independent comparative evaluation. Physical-iPhone acceptance remains open, and its results can be added to this record by the evaluator.
