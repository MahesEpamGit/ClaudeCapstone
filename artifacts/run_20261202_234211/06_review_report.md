# 06 - Review Report: Personal Recipe Collection Manager

## 1. Summary & Verdict
Reviewed all files in `src/` against 02_architecture.md and 05_implementation_summary.md. This was a static read-through; tests were not run and no code was executed. No Critical or Major defects were found. Three Minor items are noted and left open. No changes were made to `src/`.

**Verdict: PASS WITH NOTES**

## 2. Architecture Conformance
| Area | Result |
|---|---|
| Folder layout (server.js, app.js, routes/recipes.js, validation.js, db/database.js, db/recipeRepository.js, public/*) | Matches section 3 |
| Endpoints, status codes and error codes (GET list/one, POST, PUT, DELETE; 400/404/413/500; `Location` header on 201; 204 on delete) | Match section 5 |
| Check order (GET/DELETE: id then existence; PUT: id, body, existence; POST: parse, validate) | Matches |
| `q` hardening (first array element, non-string gives 400, trim, 200-char cap, empty gives full list) | Matches |
| Schema and CHECK constraints, ordering, ESCAPE clause, `updated_at` set explicitly | Match section 4 |
| Middleware order (headers, json 100kb, router, `/api` 404, static, error handler) | Matches |
| `createApp` factory with `app.locals.db`; `listen` only in server.js; HOST default 127.0.0.1 | Matches |
| UI: textContent only, no innerHTML, no inline script or style (compatible with CSP), stale-response guard, 250 ms debounce, confirm on delete, labelled inputs | Matches |
| Documented deviations (`fields.body`, extra UI elements, dependency pins) | Present in code and logged |

## 3. Findings Table
| ID | Severity | Location | Description | Suggested fix |
|---|---|---|---|---|
| R-1 | Minor | src/app.js:28-37 | The error handler maps only `entity.parse.failed` and `entity.too.large`. Other body-parser errors with a 4xx status (for example unsupported charset or encoding, 415) fall through to a 500 `internal_error`. | Add a branch: if `err.status` is 400-499, respond with that status and a generic JSON error. |
| R-2 | Minor | src/public/app.js:95-98 | If the list `fetch` rejects (network error), `emptyEl` and the stale list are not cleared. Old results stay visible beneath the error message. | Clear `listEl` and hide `emptyEl` in the rejection handler, as the `!r.ok` branch does. |
| R-3 | Minor | src/public/app.js:175-178 | `deleteRecipe` ignores the DELETE result. A 5xx or network failure is silent, and a rejected promise is unhandled. | Show an error in `#list-error` on a non-ok result, and add a rejection handler. |

Checked and found sound:
- **SQL injection:** all statements are prepared with bound parameters, and LIKE wildcards are escaped.
- **Path traversal:** static files are served only by `express.static`.
- **Information leakage:** 500 responses are generic and stack traces are only logged.
- **XSS:** no `innerHTML` anywhere.
- **IDs:** `^[1-9]\d*$` regex, with huge ids returning 404.
- **prepTime:** strict number or digit-string handling.
- **Dead code:** none found.

## 4. Fixes Applied
None. There were no Critical or Major findings, so `src/` is unchanged and there is no Code Sync Log entry beyond a review note.

## 5. Remaining Items
R-1, R-2 and R-3 (all Minor) are open and optional. None affects acceptance criteria. Tests were not touched.

## 6. Stage 7 Follow-up
- R-1 fixed in Stage 7 (src/app.js generic 4xx branch), covered by test "R-1 unsupported content-encoding gives 4xx JSON, not 500". Logged in 02_architecture.md section 10 and 05 section 7.
- R-2 and R-3 remain open (Minor, UI error-path handling); not fixed.
