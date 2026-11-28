# Security — SENTINEL 1.0.1

No formal penetration test or certification has been performed. This document describes the threat model, the controls implemented, how each one is verified, and the residual risks.

## Architecture and trust boundaries

- Static PWA with no backend, no account and no third-party request. The only inputs are the **user's keyboard**, **backup files** the user chooses, and the **URL hash**.
- Data: IndexedDB database `sentinel` (stores `assets`, `risks`, `incidents`, `tasks`, `meta`) plus `localStorage` key `sentinel.prefs.v1` for UI preferences only (language, theme, notice dismissed).
- **Data is not encrypted at rest.** Anyone with access to the unlocked device and browser profile can read it. This is disclosed in the first-run notice and on the Data & settings screen.

## Threats → controls → proof

| Threat | Control | Verified by |
|---|---|---|
| Stored DOM XSS through record text | All DOM is built with `createElement`/`textContent` (`js/dom.js`). No `innerHTML`, `insertAdjacentHTML`, `document.write` or `eval`. `h()` refuses `on*` attributes, and `href` is restricted to in-app hashes, relative paths and `blob:` | e2e `malicious text is rendered inert everywhere`, Quality Gate sink scan, ESLint `no-unsanitized` (0 errors) |
| Script injection if a sink is ever added | CSP: `default-src 'none'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`, with no `unsafe-inline` or `unsafe-eval` | Quality Gate (CSP checks), e2e headers test |
| Malicious or corrupted backup (mass assignment, prototype pollution, broken links, oversized file) | `js/backup.js`: 5 MB limit before parsing, `JSON.parse` only, exact allow-list of top-level and per-record keys (`__proto__` → rejected), UUID ids, unique ids, timestamps, the same validators as the forms, referential integrity, records **rebuilt** from allowed fields. Nothing is written unless the whole file is valid, and the write is a single transaction | 21 unit tests (`backup.test.mjs`), e2e `invalid backups leave data unchanged` (6 crafted files) |
| Data loss or inconsistency (including several open tabs) | Every mutation reads the current database, validates and writes in **one** IndexedDB transaction (`db.mutate`), so a stale tab cannot erase records or create dangling links. Other tabs refresh via BroadcastChannel. Cascade rules are pure, unit-tested functions. Every deletion is confirmed with its side effects stated, and focus defaults to *Cancel*. Leaving a form with unsaved changes asks for confirmation. Erase-all and restore are confirmed | Unit `integrity` tests, e2e link-consistency test (including reload during a write: no partial cascade) |
| Storing credentials in an unencrypted store | `looksLikeSecret()` refuses private keys, AWS/GitHub/Slack/Google keys, JWTs and `password: …` patterns in every text field. A hint is shown next to free-text fields | Unit + e2e tests |
| Display spoofing (bidi override, control characters) | `cleanText()` strips C0 controls and bidi override/isolate characters | Unit test |
| ReDoS | Regexes reviewed. The three flagged by `security/detect-unsafe-regex` are linear and tested with 50–100k-character adversarial input | Unit test |
| Clickjacking / framing | `frame-ancestors 'none'` + `X-Frame-Options: DENY` (headers; a `<meta>` CSP cannot express frame-ancestors) | e2e headers test (local server) |
| Referrer/data leakage | `Referrer-Policy: no-referrer` (meta + header). No external URLs in shipped files | Quality Gate, e2e “no third-party requests” |
| Service worker cache poisoning / overreach | Same-origin GET only, versioned cache name, old caches deleted on activate. No caching of third-party or non-`basic` responses | Code review, offline e2e test |
| Local dev server path traversal | Allow-list of top-level public entries, `normalize` + root prefix check, GET/HEAD only | e2e (`../`, `%2e%2e/`, `.git/config`, `package.json` → 404; POST → 405) |
| Markdown export injection | Cells are HTML-entity-encoded and Markdown syntax is escaped | `[R5/R6/R7]` e2e |
| Supply chain | **Zero runtime dependencies.** Dev-only: `axe-core`, `eslint` + `eslint-plugin-security`, `eslint-plugin-no-unsanitized`, `globals`, with exact versions and a lockfile | `npm audit`: 0 vulnerabilities |

Not applicable (no backend): sessions/cookies, CSRF, SSRF, CORS, OAuth, multi-tenant isolation, SQL injection, command injection in the app, server-side authorisation. These must be reassessed if a backend or sync is ever added (workflow ch. 29, 33–36).

## Recommended production headers

GitHub Pages cannot set custom headers. Measured on the live site (`evidence/deployment/report.json`), it sends `Strict-Transport-Security: max-age=31556952` but **no** CSP header, `X-Frame-Options`, `X-Content-Type-Options` or `Referrer-Policy`. Compensations in place:
- the CSP `<meta>` is enforced (script/style `'self'` only, `object-src 'none'`, `base-uri 'none'`) and `<meta name="referrer" content="no-referrer">` applies;
- **anti-clickjacking**: the app refuses to render inside a frame (`window.top !== window.self`). Verified by test R9 (Chromium + WebKit, on a server without anti-framing headers) and on the public URL;
- `nosniff`: Pages serves correct MIME types and the app loads only its own files, so the risk is low but not zero. On a host that supports headers (Netlify `_headers`, Cloudflare Pages, nginx), send the values from `scripts/serve.mjs`:

```
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
X-Frame-Options: DENY
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
Cross-Origin-Opener-Policy: same-origin
```

## Scan results (local, isolated target 127.0.0.1)

- **OWASP ZAP 2.16.1, passive only** (automation framework: spider + passive scan, **no active attack**): 0 High, 0 Medium, 0 Low. 3 informational: “CSP: Header & Meta” (both present by design), “Suspicious comments” (ordinary code comments), “Modern web application”. Report: `evidence/zap/`.
- **ESLint 9 + eslint-plugin-security 3 + no-unsanitized 4**: 0 errors, 123 warnings (`evidence/eslint.txt`). Triage:
  - `detect-object-injection` (heuristic, bracket access with a variable key): reviewed. In shipped code, keys come from fixed enums/collection names, or are checked against allow-lists before use (`backup.js`, `prefs.js`). No write uses a user-controlled key. No action needed.
  - `detect-non-literal-fs-filename` (dev server, tests): paths are constant or constrained by the traversal guard above.
  - `detect-unsafe-regex` ×2 and `detect-non-literal-regexp` ×1 (tests): reviewed as linear and covered by the ReDoS unit test.
- **npm audit**: 0 vulnerabilities (dev dependencies only).

## Hosting origin

Published at `https://vekaid-t-engine.github.io/sentinel-claude/`. This **origin is shared** with any other GitHub Pages site of the same account (VEKAID included). Browsers isolate storage per origin, not per path, so another app on that origin could technically read SENTINEL's IndexedDB/localStorage. SENTINEL's storage names (`sentinel`, `sentinel.prefs.v1`) do not collide with other apps. For full isolation, publish from a dedicated organisation or a custom domain.

## Residual risks

1. Unencrypted local data (by design, disclosed). Mitigation: user guidance, credential detection, backup reminder.
2. Backup files are plain JSON. Users must store them safely.
3. Credential detection is heuristic: it lowers the risk but does not guarantee anything.
4. Only Chromium was tested. Safari/WebKit and physical devices were not verified.
5. No independent human code review. An automated independent review was run and all its findings were fixed (see `docs/EVIDENCE.md`).

## Reporting

This is a local project with no public repository yet. Report issues to the owner directly.
