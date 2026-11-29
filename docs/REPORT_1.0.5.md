# SENTINEL 1.0.5 — post-acceptance report

**Scope.** 1.0.5 is the **post-user-acceptance** version. It is **not** the autonomous challenge deliverable: that remains **1.0.4, commit `a313e20`** ([FINAL_REPORT.md](FINAL_REPORT.md), evidence frozen in `evidence/archive/1.0.4/`). `a313e20` stays an ancestor of `main` and is not altered. Tags/releases cannot be created from this session, so the reference is identified by its SHA.

| | 1.0.4 (challenge reference) | 1.0.5 (post-acceptance) |
|---|---|---|
| Commit | `a313e20` | `af6b251` (merge of PR #1, head `bdeb325`) |
| Origin | Autonomous build, 0 corrective intervention | Owner's physical-iPhone feedback (round 1) |
| Changes | — | Readability of secondary text; compact cards. No new feature, no data/security change |
| Report | FINAL_REPORT.md | this file + ACCEPTANCE_IPHONE_1.md |
| Evidence | `evidence/archive/1.0.4/` | `evidence/1.0.5/` |

## Deployment (merge commit `af6b251`)

1. **PR #1 checks** on head `bdeb325`, read from the GitHub API before merging: gate ✓, e2e Chromium ✓, e2e WebKit ✓; mergeable `clean`. The merge was made with a SHA guard, so it would have failed if the head had moved.
2. **`main` pipeline, run 46302695804**: gate ✓ · e2e Chromium **32/32** · e2e WebKit **31/32 + 1 skipped** · deploy ✓ · verify-public Chromium **24/24** · verify-public WebKit **23/24 + 1 skipped**, 0 failed. Logs are in `evidence/1.0.5/ci/*-main.txt`.
3. **Direct check from this environment** (`evidence/1.0.5/deployment-direct/`): the live `index.html` and `sw.js` report **1.0.5**; verifier **23/24, 0 failed, 1 not verifiable here** (HTTP → HTTPS; it passed in CI: `301` to HTTPS).
4. **Lighthouse 12.6.1 on the public URL** (lab, `evidence/1.0.5/lighthouse/`): mobile Perf/A11y/BP **100/100/100**, FCP 0.9 s, LCP 1.1 s, TBT 0 ms, CLS 0, 54 KiB; desktop 100/100/100, LCP 0.3 s. SEO 60 is caused by the intentional `noindex`.

## Service-worker update for users who already installed the PWA

This was tested on the **live site** with a persistent Chromium profile (`evidence/1.0.5/sw-update/`, script `sw-public.cjs`):

| Step | Observed |
|---|---|
| Before merge: install the live 1.0.4, create a record | page 1.0.4 · SW in control · caches `["sentinel-shell-1.0.4"]` · asset “Installed-before-update asset” |
| After deploying 1.0.5: reopen the **same profile** | the old SW serves 1.0.4 instantly (offline-first) and the browser fetches the new `sw.js` |
| New worker installs and activates (skipWaiting + clients.claim) | toast **“A new version is ready. Reload”** shown · caches `1.0.4` + `1.0.5` during the switch |
| After **Reload** | page **1.0.5** · caches `["sentinel-shell-1.0.5"]` only (old cache deleted) · **user data intact** |

Expected behaviour on a device: the first launch after a release still shows the previous version, a banner offers to reload, and the reload shows 1.0.5. Data is kept. **Limitations:** this was observed in Chromium. Safari/iOS (home-screen app) was not tested here, and iOS decides when to check a service worker, so the update may only appear at a later launch.

## Validation status of 1.0.5

| Item | Status |
|---|---|
| Readability (iPhone #1) | 🔧 fixed; emulated ✅ (Chromium + WebKit). The test fails on a313e20 |
| Card density (iPhone #2) | 🔧 fixed; emulated ✅ (Chromium + WebKit). The test fails on a313e20 |
| French completeness, touch targets + axe, CRUD/persistence (iPhone #3–#6) | emulated ✅, no defect found |
| Public deployment | ✅ verified (CI + direct) |
| SW update for installed users | ✅ Chromium, live site · ❌ iOS not tested |
| Physical iPhone: persistence, CRUD, PDF, offline, VoiceOver | ❌ **not tested**, protocol in ACCEPTANCE_IPHONE_1.md |

## Separate self-assessment of 1.0.5 (not the challenge score)

The **challenge self-assessment stays 83/100 for 1.0.4**. 1.0.5 exists only because of user feedback, so the *Autonomy* criterion does not apply to it. Scores are given on the other 95 points for transparency. The independent evaluator may ignore them.

| Design | UX | Functionality | Security | Performance | Code | A11y/L10n | Traceability | Autonomy | Total |
|---|---|---|---|---|---|---|---|---|---|
| 13/15 | 13/15 | 18/20 | 13/15 | 9/10 | 8/10 | 4/5 | 4/5 | n/a | **82/95** |

Changes from 1.0.4:
- Design +1 and UX +1: confirmed readability and density defects were fixed, with tests that fail on the previous version.
- The other criteria are unchanged: no new evidence on a physical device, the same security posture, and lab-only performance.
