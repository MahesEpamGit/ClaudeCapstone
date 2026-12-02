# 03 - Design Review: Personal Recipe Collection Manager

## 1. Summary & Verdict
**Verdict: APPROVED WITH CHANGES** (0 Blockers, 3 Major, 8 Minor).

The architecture is simple, fits the default stack (Node, Express, SQLite, plain JS, Jest and Supertest), and covers every FR and NFR. Schema, API, and frontend agree on field names and types: `prep_time` maps to `prepTime`, the title limit is 200 in both validation and the DB CHECK, and the error shape is consistent. Parameterized queries, LIKE escaping, and `textContent` rendering are sound.

The Major issues are:
1. The UI-level acceptance criteria have no automated verification path.
2. The server binds to all interfaces by default with no authentication.
3. The `q` query parameter is not type-hardened.

The known wording flaw in section 5 (the "? No:" phrase) is logged as M-4 and is a required fix.

## 2. Coverage Matrix
| Requirement | Design element | Status |
|---|---|---|
| FR-1, FR-2, FR-3 | validation.js, POST, form errors, DB CHECK | Covered |
| FR-4, FR-5 | list(), get(), list and detail UI | Covered |
| FR-6, FR-7 | `GET ?q=`, escaped LIKE, debounce, clear handler | Covered (see m-2, m-3) |
| FR-8 | Two empty-state texts | Covered, but no automated test (M-1) |
| FR-9, FR-10 | PUT, 404 and `changes===0` | Covered (see M-4) |
| FR-11, FR-12 | DELETE, `window.confirm` | Covered, but no automated test (M-1) |
| FR-13, NFR-4 | database.js, `persistence.test.js` | Covered |
| FR-14 | src/public | Covered |
| NFR-1 | server.js, PORT default 3000 | Covered (see M-2) |
| NFR-2 | Table scan, synchronous prepared statements | Covered, no perf test (m-6) |
| NFR-3 | styles.css, media query | Covered, manual check only (m-7) |
| NFR-5 | better-sqlite3 prebuilt binaries | Covered (see m-1) |
| NFR-6 | Stack | Covered |
| NFR-7 | `textContent`, prepared statements | Covered, but AC-16 untested (M-1) |
| NFR-8 | tests/ | API only (M-1) |
| AC-1 to AC-11, AC-14 | API test suites | Verifiable via Supertest and persistence test |
| AC-8, AC-9, AC-12, AC-13, AC-15, AC-16 | UI behaviour | **No automated verification path** (M-1) |

## 3. Findings Table
| ID | Severity | Section | Issue | Recommendation |
|---|---|---|---|---|
| M-1 | Major | 3 (tests), 6 | UI ACs have no automated verification. AC-8 and AC-9 (search clear and empty state), AC-12 and AC-13 (confirm and cancel), AC-15 (UI loads), and AC-16 (XSS) cannot be checked with the `node` Jest environment and the three listed test files. There is no AC-to-test mapping either. | Add an AC-to-test matrix to the architecture. Add `tests/ui.test.js`, using `@jest-environment jsdom` with a mocked `fetch`, to cover the empty-state text, the clear-search reload, confirm true and false (DELETE called or not), and a title of `<script>alert(1)</script>` rendered as text. Add a Supertest `GET /` returning 200 HTML for AC-15. Add a static assertion that `public/app.js` contains no `innerHTML`. List `jest-environment-jsdom` as a devDependency. |
| M-2 | Major | 3 (server.js), 7 | `listen(PORT)` with no host binds all interfaces. An unauthenticated CRUD API is then reachable from the LAN. The security section claims "localhost" only. | Specify `listen(PORT, '127.0.0.1')`, optionally overridable via `HOST`. Add this to the security table. `http://localhost:3000` still works. |
| M-3 | Major | 5 (q), 7 | `?q=a&q=b` or `?q[x]=1` yields an array or object in Express. That can throw in `trim()` and cause a 500, or produce an unpredictable bind value. No length cap on `q`. | State that a non-string `q` returns 400 `validation_error` (or uses the first value), and that `q` is capped at 200 chars. Add a test. |
| M-4 | Major (wording, Minor in effect) | 5 (Behaviour details, PUT bullet) | The text "On PUT, id check and 404 take precedence over body validation? No: order is ..." is a garbled question-and-answer that reads as contradictory. | Rewrite as: "On PUT, checks run in this order: (1) id format, 400 `invalid_id`; (2) body validation, 400 `validation_error`; (3) existence, 404 `not_found`. Tests for 404 must therefore send a valid body." Apply the same clarity to the DELETE and GET ordering. |
| m-1 | Minor | 1, 7, 8 (D1) | The fallback to `node:sqlite` contradicts D1, which rejects it because Jest module resolution is unreliable. Node 22 is stated, but `engines` is not pinned. | Drop the fallback or label it "manual contingency, untested". Add `"engines": {"node": ">=22"}` to package.json. |
| m-2 | Minor | 4 | `idx_recipes_title COLLATE NOCASE` is never used by `LIKE '%x%'`. It adds write cost and a misleading NFR-2 justification. | Remove the index. The scan of 1,000 rows is sufficient, as the doc already states. |
| m-3 | Minor | 4 | SQLite LIKE is case-insensitive for ASCII only. "TOMATO" works, but "ÉCLAIR" and "éclair" will not match. | Document the ASCII-only limitation as accepted, or lowercase in JS. Add it to the assumptions. |
| m-4 | Minor | 5 (prepTime) | The upper bound of 100000 and the digits-only string leniency are not in the requirements. The error message only says "0 or more". | Either mention the cap in the message ("0 to 100000") or trace it as a design assumption. Add boundary tests for 0, 100000, 100001, "12", "1.5", "-1", and "" . |
| m-5 | Minor | 5, 6 | Error codes omit the body-parser 413 (payload too large). Out-of-order responses from debounced searches could render stale results. | Add a `payload_too_large` (413) code. In `app.js`, ignore responses from superseded requests (request counter or AbortController). |
| m-6 | Minor | 9 (NFR-2) | There is no automated check of the 500 ms target. | Add an optional smoke test that seeds 1,000 rows and asserts list and search under 500 ms. |
| m-7 | Minor | 6 (NFR-3) | The 360 px layout and labels are not automatable as written. | Add a jsdom assertion that every input has an associated `<label>`. Record the viewport check as a manual item. |
| m-8 | Minor | 7 | Only `nosniff` is set. Unknown `/api/*` 404 handling must be registered before any static fallback. | Add `Content-Security-Policy: default-src 'self'` as defence in depth. State the middleware order: json, api router, api 404, static, error handler. |

## 4. Required Changes (for Architecture Agent, Stage 2 loop)
1. (M-1) Add an AC-to-test traceability table. Add `tests/ui.test.js` (jsdom) and a `GET /` test. Add `jest-environment-jsdom` to the dev dependencies and the folder structure.
2. (M-2) Bind to `127.0.0.1` by default and update section 3, section 7, and D8.
3. (M-3) Define and test the handling of non-string and overlong `q`.
4. (M-4) Replace the garbled PUT-ordering bullet with the explicit three-step order shown above. Remove the "? No:" phrasing.
5. (m-1, m-2) Reconcile the `node:sqlite` fallback with D1, add `engines`, and remove the unused NOCASE index.
6. Recommended, not blocking: m-3 to m-8.

## 5. Sign-off
Reviewer: Design Review Agent (Stage 3). Verdict: **APPROVED WITH CHANGES**. There are no Blockers. Proceed to one Stage 2 revision (iteration 1 of 2) that applies required changes 1 to 5. A re-review is needed only to confirm that M-1 to M-4 are resolved.

## 6. Re-review (iteration 1)

**Final verdict: APPROVED.** No Blockers or Majors remain.

Resolution check:
| ID | Status | Evidence in revised 02_architecture.md |
|---|---|---|
| M-1 | Resolved | Section 6.1 AC-to-test table. `ui.test.js` (jsdom, mocked fetch and confirm, fake timers), `GET /` test for AC-15, static no-`innerHTML` check, `jest-environment-jsdom` devDependency, D10. |
| M-2 | Resolved | `listen(PORT, HOST)` with `HOST` defaulting to `127.0.0.1`. Updated in sections 1, 3, 7 and D8. |
| M-3 | Resolved | `validateQuery` rules 1 to 5: first array value, 400 for objects and non-strings, 200-char cap, "never a 500". API tests listed. D12. |
| M-4 | Resolved | Explicit per-endpoint check order. The "? No:" text is gone. |
| m-1 to m-8 | All applied | `engines`, no `node:sqlite` fallback, NOCASE index removed, ASCII-only note, prepTime message and boundaries, 413 code, request counter, perf test, label check, CSP and middleware order. |

New findings (all Minor, non-blocking, can be handled during implementation):
| ID | Severity | Section | Issue | Recommendation |
|---|---|---|---|---|
| n-1 | Minor | 3 (UI test approach) | `app.js` is loaded after `DOMContentLoaded` may already have fired in jsdom, so an init handler bound to that event may never run. The text hedges between two approaches. | Pick one: `app.js` runs init immediately (script at end of body), or checks `document.readyState`. Use `jest.isolateModules` per test. |
| n-2 | Minor | 3, 9 | `perf.test.js` is "optional" but sits in the default `npm test` glob, which risks flaky timing on slow machines. | Gate it behind an env var (for example `PERF=1`) or use a generous threshold. |
| n-3 | Minor | 6.1, 9 | FR-5 (detail view) has only an API test, with no UI assertion. | Add one jsdom check that the detail view shows ingredients and instructions as text. |
| n-4 | Minor | 7 (CSP) | `default-src 'self'` blocks inline scripts and styles. | Ensure `index.html` uses no inline `<script>`, `<style>` or `style=` attributes. Add this to the UI test. |

Sign-off (iteration 1): Design Review Agent. **APPROVED.** Proceed to Stage 4 (implementation). Fold n-1 to n-4 in as implementation notes.
