# 07 - Verification Report: Personal Recipe Collection Manager

## 1. Summary
- Command: `npm test` (Jest 29; `npx jest --coverage` for coverage). Perf suite gated by `RUN_PERF=1`.
- Default run: 4 suites passed, 1 skipped (perf). Tests: 114 passed, 0 failed, 2 skipped (perf), 116 total.
- Perf run (`RUN_PERF=1 npx jest tests/perf.test.js`): 2 passed, 0 failed.
- Coverage (src/): statements 92.81%, branches 90.96%, functions 93.33%, lines 94.16%. `src/server.js` is 0% (not loaded by tests; manual only).
- All tests use `:memory:` or an `os.tmpdir()` temp directory (removed in `afterAll`). `data/database.sqlite` is never touched.
- One src change (R-1); see section 5.

## 2. Test Inventory
| File | Tests (count) | Criteria covered |
|---|---|---|
| tests/validation.test.js | prepTime accept/reject boundaries; blank/long title; multi-error; trim; non-object body; validateQuery; isValidId; escapeLike | AC-2, AC-3, FR-1, FR-2, FR-3, FR-9, q hardening |
| tests/api.recipes.test.js | POST create/validation/invalid JSON/413/R-1; GET list/search/hardening; GET by id; PUT incl. check order; DELETE; static `/`; headers; JSON 404; generic 500 | AC-1..AC-7, AC-9..AC-12, AC-15, NFR-7 |
| tests/persistence.test.js | reopen file DB, dir auto-create, repeated open keeps data, CHECK constraints, update/remove missing | AC-14, FR-13, NFR-4 |
| tests/ui.test.js (jsdom, isolateModules) | list render; empty-state texts; list error; debounce + encoding; clear search; stale guard; delete confirm/cancel; detail view; add/edit/cancel form; client validation; server field errors; XSS text; no innerHTML; CSP static check; labels | AC-1..AC-5, AC-8, AC-9, AC-10, AC-12, AC-13, AC-16, FR-2, FR-5, NFR-3, NFR-7 |
| tests/perf.test.js (RUN_PERF=1) | list and search over 1000 rows under 500 ms | NFR-2 |

## 3. Acceptance Criteria Matrix
| Criterion | Test(s) | Result |
|---|---|---|
| AC-1 create | api: "AC-1 creates 201 with Location"; ui: "AC-1 valid submit POSTs payload..." | Pass |
| AC-2 blank fields | api: "AC-2 blank fields give 400"; ui: "AC-2 client-side validation..."; validation tests | Pass |
| AC-3 prepTime invalid | api "AC-3 prepTime"; PUT "AC-3"; ui "AC-3 client rejects"; validation | Pass |
| AC-4 list | api "AC-4 lists all newest first"; ui "AC-4 renders title and prep time" | Pass |
| AC-5 detail | api "AC-5 returns full recipe"; ui "View shows ingredients..." | Pass |
| AC-6 search title, case-insens. | api "AC-6 by title" | Pass |
| AC-7 search ingredient | api "AC-7 by ingredient" | Pass |
| AC-8 clear search | api "AC-8 empty q returns all"; ui "AC-8 clearing search..." | Pass |
| AC-9 empty state | api "AC-9"; ui two empty-state tests | Pass |
| AC-10 edit | api "AC-10 updates and persists"; ui "AC-10 Edit prefills and PUTs" | Pass |
| AC-11 404 | api GET/PUT/DELETE "AC-11 unknown id 404" | Pass |
| AC-12 delete confirmed | api "AC-12 deletes then 404"; ui "AC-12 confirm true..." | Pass |
| AC-13 delete cancelled | ui "AC-13 confirm false sends no DELETE" | Pass |
| AC-14 persistence | persistence "AC-14 data survives close and reopen" | Pass (DB layer; see Gaps) |
| AC-15 UI served | api "AC-15 GET / serves UI", static assets | Pass (via createApp; see Gaps) |
| AC-16 XSS inert | ui "AC-16 script in title...", "no innerHTML" | Pass (jsdom) |
| NFR-2 | perf.test.js | Pass when RUN_PERF=1 (skipped by default) |
| NFR-3 | ui "every input/textarea has label" | Pass (labels only; 360 px manual, not verified) |
| NFR-7 | headers test, no-innerHTML, CSP static check, injection test | Pass |

## 4. Test Run Output (trimmed)
```
PASS tests/validation.test.js
PASS tests/persistence.test.js
PASS tests/api.recipes.test.js
PASS tests/ui.test.js
Test Suites: 1 skipped, 4 passed, 4 of 5 total
Tests:       2 skipped, 114 passed, 116 total

All files             |   92.81 |    90.96 |   93.33 |   94.16
 src/app.js           |   ~97   |   ~81    |   100   |  ~97   (uncovered: 500 console path partly)
 src/server.js        |    0    |    0     |    0    |   0
 validation.js, db/*  |  100    |  100     |  100    |  100
 public/app.js        |   92    |   85     |   91    |   96   (R-2/R-3 paths)
 routes/recipes.js    |   92    |  100     |  100    |   91   (next(err) catch branches)

RUN_PERF=1 npx jest tests/perf.test.js  ->  Tests: 2 passed, 2 total
```

## 5. Defects Found & Fixed
| ID | Description | Resolution |
|---|---|---|
| R-1 (from review) | src/app.js returned 500 for non-parse/too-large 4xx body-parser errors (e.g. 415 unsupported content-encoding) | Fixed: generic 4xx branch in the error handler returning the original status and `bad_request`. Test added. Logged in 02 section 10, 05 section 7, 06 section 6. |
| Test defect | First R-1 test used `charset=utf-16`, which superagent turned into a 400 invalid_json; the test was wrong, not the code | Test changed to use `Content-Encoding: br` (415). |
No other code defects found.

## 6. Gaps / Not Verified
- 360 px responsive layout (NFR-3): manual only, not verified.
- AC-14 verified at DB-layer reopen, not by restarting `npm start`; AC-15 verified via `createApp` and Supertest, not a real browser on localhost:3000. `src/server.js` (NFR-1 host/port defaults) has no automated test.
- UI behaviour verified in jsdom with a mocked `fetch`; no real-browser or end-to-end run.
- R-2 (list fetch rejection leaves stale list) and R-3 (delete failure silent) remain open Minor items, untested.
- Perf test is skipped by default; passed when run with `RUN_PERF=1` on this machine only.

## 7. Code Sync Log
| Date | Change | Artifact updated |
|---|---|---|
| 2026-12-02 | Added tests/validation, api.recipes, persistence, ui, perf test files | 02_architecture.md section 10; 05 section 7 |
| 2026-12-02 | src/app.js: generic 4xx fallback in error handler (R-1) | 02_architecture.md section 10; 05 section 7; 06 section 6 |
