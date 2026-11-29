# iPhone acceptance — round 1 (2026-11-29)

**Input**: the owner's written report of a first test on a physical iPhone (68 s video). The video itself was **not transmitted** to this session, so this report relies only on the written observations. Reference commit: `a313e20` (challenge closure). Correction branch: `ux/recette-iphone-1` → version 1.0.5. The live site stays on 1.0.4 until the owner merges.

## Status legend

- **iPhone ✅**: observed by the owner on the physical iPhone.
- **Emulated ✅**: automated test on an emulated iPhone 13 (viewport, DPR 3, touch, iOS user agent), Chromium locally and WebKit in CI. **Not a physical-device validation.**
- **Not tested ❌**: no evidence on a physical device.
- **Fixed 🔧**: defect confirmed by measurement, then fixed and covered by a test.

## Observed on the physical iPhone (owner)

| Function | Status |
|---|---|
| App opens | iPhone ✅ |
| Five main sections reachable | iPhone ✅ |
| Sample data loads | iPhone ✅ |
| Navigation works visibly | iPhone ✅ |
| English → French switch | iPhone ✅ |
| No obvious crash | iPhone ✅ (during the 68 s recorded) |

## Points to examine

| # | Point | Finding (measured on emulated iPhone 13, French) | Status |
|---|---|---|---|
| 1 | Readability of secondary text | **Confirmed.** Dock labels, “Sample” tag and score level at 11 px; indicator subtitles, tags, counts, hints, “Required/optional” at 13 px | 🔧 Fixed: sentences and details ≥ 14 px; short labels ≥ 12 px (dock 12 px, legends/axes 13 px). Test `[iPhone #1]` **fails on a313e20, passes on 1.0.5** |
| 2 | Card density | **Confirmed.** Risk cards 345–394 px with 6–8 tags, task cards 277–346 px; Edit/Delete/Add-task wrapped on 2 rows | 🔧 Fixed: status-only badges (≤ 3), one details line, one links line, description clamped to 2 lines, score chip beside the title only, Edit/Delete as 44 px icon buttons on phones (accessible names kept). Risk cards 285–327 px, task cards 244–285 px. Test `[iPhone #2]` **fails on a313e20, passes on 1.0.5** |
| 3 | Translations in forms and messages | No untranslated string found in French: screens, 4 forms with validation errors, discard and delete dialogs, toast, aria-labels | Emulated ✅ (no defect, so nothing to fix). Test `[iPhone #3]` passes on a313e20 and 1.0.5. **Not checked on the physical iPhone** |
| 4 | Touch targets and accessibility | All controls ≥ 44 × 44 px on 7 screens and in the 4 form sheets. axe-core: 0 WCAG A/AA violation in French on the iPhone profile | Emulated ✅ (no defect). Test `[iPhone #4]`. **VoiceOver not tested** ❌ |
| 5 | Persistence after reload | Create → reload → present; edit → reload → updated; delete → reload → gone, sample data untouched | Emulated ✅. Test `[iPhone #5/#6]`. **Physical iPhone: not tested ❌** |
| 6 | Real create / edit / delete | Same test, by touch, with confirmation dialog | Emulated ✅. **Physical iPhone: not tested ❌** |
| 7 | PDF download on Safari iOS | The report uses the browser's print dialog (“Print or save as PDF”). Its behaviour in iOS Safari and in the home-screen app could not be observed here | **Not tested ❌**. No change made |
| 8 | Offline on a real iPhone | Verified on Chromium (local and public URL). Playwright WebKit on Linux cannot emulate offline under a service worker | **Not tested ❌** on WebKit or iPhone |

Points 5–8 are **not declared validated**, as the owner requested.

## Non-regression

- Local: Quality Gate 27/27, unit 37/37, e2e **32/32** on Chromium (27 previous + 5 new iPhone tests), ESLint 0 errors.
- CI on pull request #1 (run 46294022358, commit before this note): gate ✓, **Chromium 32/32**, **WebKit 31/32 + 1 skipped** (offline + service worker, a Playwright WebKit/Linux limit). The 5 iPhone acceptance tests pass on **both** engines. Deploy and public verification were skipped (PR, by design). Logs: `evidence/ci/e2e-chromium-run46294022358-pr1.txt`, `evidence/ci/e2e-webkit-run46294022358-pr1.txt`.
- Visual check: risk and task lists in light and dark mode at iPhone 13 size.

## Protocol for the next physical-iPhone round (points 5–8)

1. **Persistence**: add an asset, close Safari completely (swipe it away), reopen the URL. The asset is still there. Edit it, reload, and the change remains. Delete it (confirm), reload, and it is gone.
2. **PDF**: Report → “Print or save as PDF”. In Safari: share sheet → Print → pinch the preview, or Share → Save to Files. Repeat from the home-screen app. Note what happens in each case.
3. **Offline**: open the app once with network; turn on airplane mode; force-close; reopen from the home screen. The screens and data must still show. Make an edit offline, reconnect, and check it is kept.
4. **VoiceOver** (optional): navigate the dock and open a form.

## Files changed (post-delivery intervention P4)

`css/app.css` (type sizes, card grid, phone icon buttons), `js/ui/views.js` (card anatomy), `js/i18n.js` (2 keys: linked assets/risks lines), `tests/e2e/iphone-acceptance.test.cjs` (new), version files (1.0.5). No change to data, storage, security or the service worker logic, apart from its version bump.
