# Evidence layout

| Folder | Version | Content |
|---|---|---|
| `archive/1.0.4/` | **1.0.4: challenge reference** (autonomous build, commit `a313e20`) | Exact copy of `evidence/` at `a313e20`: 78 files, byte-identical to the Git blobs of that commit (checked with `git hash-object`). Frozen, never edited |
| `1.0.5/` | **1.0.5: post-acceptance** (owner's iPhone feedback, merge commit `af6b251`) | Public deployment checks, service-worker update proof, CI logs (PR #1 and `main`), local suites, Lighthouse on the public URL |
| everything else in `evidence/` | latest working outputs | Files rewritten by `npm run gate`, `npm test`, `npm run test:e2e` (screenshots, axe report…). Use the two folders above for version-specific proof |

Reports: 1.0.4 → [docs/FINAL_REPORT.md](../docs/FINAL_REPORT.md) · 1.0.5 → [docs/REPORT_1.0.5.md](../docs/REPORT_1.0.5.md).
