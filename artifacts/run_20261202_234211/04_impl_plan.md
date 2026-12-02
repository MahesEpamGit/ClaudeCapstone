# 04 - Implementation Plan: Personal Recipe Collection Manager

Inputs: 02_architecture.md (iteration 1), 03_design_review.md (verdict APPROVED, section 6 re-review; n-1..n-4 folded in below).

## 1. Plan Summary
- 16 small tasks, ordered scaffold, database, validation and API, frontend, tests, final check.
- Stack: Node >=22, Express 4, better-sqlite3, Jest, Supertest, jest-environment-jsdom. No build step.
- Re-review notes folded in:
  - n-1: `src/public/app.js` initialises immediately (script tag at end of `<body>`). If `document.readyState === 'loading'` it defers init to `DOMContentLoaded`, otherwise it runs init at once. UI tests load it with `jest.isolateModules` per test.
  - n-2: `tests/perf.test.js` runs only when `RUN_PERF=1`; otherwise `describe.skip`. It is not part of the default `npm test`.
  - n-3: `ui.test.js` includes a detail-view test for FR-5. It checks that ingredients and instructions appear as text.
  - n-4: CSP is `default-src 'self'`, so `index.html` has no inline `<script>`, `<style>` or `style=` attributes. `app.js` and `styles.css` are external files. Scripts set no `style` attributes; they toggle the `hidden` attribute or CSS classes. A UI test asserts there are no inline scripts or styles.
- Every task touching `src/` or `tests/` is flagged DOC SYNC. Per CLAUDE.md, after such a task the matching `artifacts/` markdown (mainly 02_architecture.md section 10 Code Sync Log) is updated.

## 2. Task List
| ID | Title | Files | Depends on | Covers | Doc sync |
|---|---|---|---|---|---|
| T-1 | Project scaffold | package.json, .gitignore | none | NFR-5, NFR-6, NFR-8 | No (root files) |
| T-2 | DB connection and schema | src/db/database.js | T-1 | FR-13, NFR-4 | Yes |
| T-3 | Validation module | src/validation.js | T-1 | FR-2, FR-3, FR-6 (q), FR-1, FR-9 | Yes |
| T-4 | Recipe repository | src/db/recipeRepository.js | T-2 | FR-1, FR-4, FR-5, FR-6, FR-7, FR-9, FR-10, FR-11 | Yes |
| T-5 | Recipes router | src/routes/recipes.js | T-3, T-4 | FR-1..FR-11 (API) | Yes |
| T-6 | App factory | src/app.js | T-2, T-4, T-5 | FR-10, FR-14, NFR-7 | Yes |
| T-7 | Server entry | src/server.js | T-6 | NFR-1, NFR-5 | Yes |
| T-8 | HTML page | src/public/index.html | T-6 | FR-14, NFR-3, NFR-7 | Yes |
| T-9 | Stylesheet | src/public/styles.css | T-8 | NFR-3 | Yes |
| T-10 | Frontend logic | src/public/app.js | T-8 | FR-1..FR-9, FR-11, FR-12, FR-14, NFR-7 | Yes |
| T-11 | Validation unit tests | tests/validation.test.js | T-3 | FR-1, FR-2, FR-3, FR-9 | Yes |
| T-12 | API tests | tests/api.recipes.test.js | T-6, T-8 | FR-1..FR-11, FR-14 | Yes |
| T-13 | Persistence test | tests/persistence.test.js | T-2, T-4 | FR-13, NFR-4 | Yes |
| T-14 | UI tests (jsdom) | tests/ui.test.js | T-10 | FR-2, FR-4..FR-8, FR-11, FR-12, FR-14, NFR-3, NFR-7 | Yes |
| T-15 | Perf smoke test (gated) | tests/perf.test.js | T-6 | NFR-2 | Yes |
| T-16 | Full verification and doc sync | artifacts/*.md (code sync log) | all | All | Yes |

## 3. Task Details

### T-1 Project scaffold
- Create `package.json`:
  - `name`: `recipe-manager`, `version`: `1.0.0`, `private`: true.
  - `engines`: `{ "node": ">=22" }`.
  - `scripts`: `"start": "node src/server.js"`, `"test": "jest"`.
  - `dependencies`: `express` (^4), `better-sqlite3`.
  - `devDependencies`: `jest`, `supertest`, `jest-environment-jsdom`.
  - `jest` config: `testEnvironment: "node"`, `testMatch: ["**/tests/**/*.test.js"]`. UI test overrides with the docblock.
- Create `.gitignore` with:
  ```
  node_modules/
  data/*.sqlite*
  coverage/
  ```
- Verify: `npm install` succeeds. `node -e "require('express');require('better-sqlite3')"` exits 0. `npm test -- --passWithNoTests` exits 0.

### T-2 DB connection and schema (src/db/database.js)
- `openDatabase(path)`: for a file path, `fs.mkdirSync(dirname, {recursive:true})`. Skip mkdir for `:memory:`. Open with better-sqlite3 and run `PRAGMA journal_mode = WAL`. Run the `CREATE TABLE IF NOT EXISTS recipes` schema from architecture section 4, with its CHECK constraints. Return the db.
- Verify: `node -e "const d=require('./src/db/database').openDatabase(':memory:');console.log(d.prepare('select count(*) c from recipes').get())"` prints `{ c: 0 }`.

### T-3 Validation module (src/validation.js)
- `validateRecipeInput(body)` returns `{valid, errors, value}`. Title, ingredients and instructions must be non-blank strings, trimmed, with title max 200. `prepTime` is a JSON number or a digits-only string, an integer from 0 to 100000, with the message "Prep time must be a whole number of minutes (0 to 100000)". Collect all field errors. A non-object body is invalid.
- `validateQuery(q)` returns `{ok, value | error}` following rules 1 to 5 in architecture section 5: missing gives `''`; array uses the first element; non-string gives 400 "q must be a string"; trim; more than 200 chars gives "q must be at most 200 characters".
- Also export `isValidId` (`/^[1-9]\d*$/`) and `escapeLike`.
- Verify: `npx jest tests/validation.test.js` (after T-11).

### T-4 Recipe repository (src/db/recipeRepository.js)
- `createRepository(db)` returns `list(q)`, `get(id)`, `create(v)`, `update(id, v)`, `remove(id)`.
- Prepared statements with bound params only. `list` orders by `created_at DESC, id DESC`. With a non-empty q it uses `title LIKE @p ESCAPE '\' OR ingredients LIKE @p ESCAPE '\'`, where `@p = '%' + escapeLike(q) + '%'`.
- `update` sets `updated_at` explicitly and returns `null` when `changes===0`. `remove` returns a boolean from `changes`. Row-to-JSON mapping: `prepTime`, `createdAt`, `updatedAt`.
- Verify: node one-liner creating, listing and searching in `:memory:`. Fully verified by T-12 and T-13.

### T-5 Recipes router (src/routes/recipes.js)
- Factory `createRecipesRouter(repo)`.
  - `GET /` uses `validateQuery`, then `repo.list`.
  - `GET /:id` and `DELETE /:id` check id format (400 `invalid_id`), then existence (404 `not_found`). DELETE returns 204.
  - `POST /` validates the body (400 `validation_error` with `fields`), then returns 201 plus a `Location` header.
  - `PUT /:id` checks in this order: id format, body validation, existence.
- All errors use the standard `{error:{code,message,fields?}}` shape. Errors are forwarded with `next(err)` for unexpected cases.
- Verify: covered by T-12.

### T-6 App factory (src/app.js)
- `createApp({dbPath})` opens the DB, builds repo and router, and sets `app.locals.db`. Middleware order:
  1. Security headers: `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'self'`.
  2. `express.json({limit:'100kb'})`.
  3. `/api/recipes` router.
  4. `/api` 404 JSON handler.
  5. `express.static(src/public)`.
  6. Error handler. It maps `entity.parse.failed` to 400 `invalid_json` and `entity.too.large` to 413 `payload_too_large`. Anything else is a logged 500 `internal_error` with no stack trace to the client.
- Exports `{ createApp }`; never calls `listen`.
- Verify: `node -e "const {createApp}=require('./src/app');console.log(typeof createApp({dbPath:':memory:'}).use)"` prints `function`.

### T-7 Server entry (src/server.js)
- `createApp({dbPath: path.join(__dirname,'..','data','database.sqlite')}).listen(PORT||3000, HOST||'127.0.0.1')`. Log the URL.
- Verify: `npm start`, then `curl http://localhost:3000/api/recipes` returns `[]`. `data/database.sqlite` is created.

### T-8 HTML page (src/public/index.html)
- Sections: header with "Add recipe" button; search input (`id=search`, with label); list `<ul>`; `<p id="empty">`; detail section; form section with four labelled fields (`label for`), per-field error elements with `aria-live=polite`.
- Views are toggled with the `hidden` attribute.
- n-4: no inline `<script>` body, no `<style>`, no `style=` attributes. Links `styles.css`. Loads `<script src="app.js">` at the end of `<body>` (n-1).
- Verify: `GET /` returns 200 `text/html` (T-12).

### T-9 Stylesheet (src/public/styles.css)
- System font stack, single column with `max-width:720px`, visible focus states, adequate contrast, `@media (max-width:480px)` stacking buttons, `white-space:pre-wrap` for the ingredients and instructions classes, and a `[hidden]{display:none}` rule.
- Verify: manual check at 360 px width (NFR-3).

### T-10 Frontend logic (src/public/app.js)
- n-1: wrap setup in `init()`. At the bottom, `if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();`.
- Resolve `fetch` and `window.confirm` at call time. No `innerHTML` anywhere; use `textContent` and `createElement`.
- Features:
  - List and cards with "N min", plus View/Edit/Delete buttons (FR-4).
  - Detail view with ingredients, instructions and prep time (FR-5).
  - Search debounced 250 ms, `encodeURIComponent`, clear reloads the full list without `q` (FR-6, FR-7). `requestId` counter discards stale responses.
  - Empty-state texts: "No recipes yet. Add your first one." vs "No recipes match your search." (FR-8).
  - Add/edit form, shared. Client checks mirror the server; 400 `fields` shown inline (FR-1, FR-2, FR-3, FR-9).
  - Delete with `window.confirm("Delete this recipe?")`; cancel does nothing (FR-11, FR-12).
  - Sets no inline styles.
- Verify: manual smoke in a browser, then T-14.

### T-11 Validation unit tests (tests/validation.test.js)
- prepTime boundaries: 0 ok, 100000 ok, 100001 rejected, "12" ok, "1.5" rejected, "-1" rejected, "" rejected, null, true, NaN rejected. Blank title/ingredients/instructions. Title 200 vs 201. Multiple errors collected. Trim behaviour. `validateQuery` cases (array, object, 200/201 chars, empty after trim). `isValidId` and `escapeLike`.
- Verify: `npx jest tests/validation.test.js`.

### T-12 API tests (tests/api.recipes.test.js)
- Use `createApp({dbPath:':memory:'})` per test or file and close `app.locals.db` in `afterAll`.
- Cases: create (201, Location); validation 400 with `fields`; list newest-first; detail; 404 and 400 invalid id (GET, PUT with valid body, DELETE); update; delete then 404; search by title and by ingredients, case-insensitive, `%` and `_` literal, empty `q` returns all, no match returns `[]`; q hardening (`?q=a&q=b` first used, `?q[x]=1` 400, 201 chars 400, 200 chars 200); malformed JSON 400 `invalid_json`; body over 100kb 413 `payload_too_large`; unknown `/api/x` JSON 404; PUT order (bad id before body, body before existence); `GET /` 200 `text/html` containing the search input and form; response headers include nosniff and CSP.
- Verify: `npx jest tests/api.recipes.test.js`.

### T-13 Persistence test (tests/persistence.test.js)
- Use a temp file path (`os.tmpdir()`): open, create via repo, close, reopen, read back. Check the parent directory is auto-created. Clean up files in `afterAll`.
- Verify: `npx jest tests/persistence.test.js`.

### T-14 UI tests (tests/ui.test.js)
- First line `/** @jest-environment jsdom */`. Setup per test: load `src/public/index.html` body into the document, set `global.fetch = jest.fn()`, `window.confirm = jest.fn()`, `jest.useFakeTimers()`, then `jest.isolateModules(() => require('../src/public/app.js'))` (n-1).
- Cases:
  - AC-8: type term, clear, advance 250 ms; the last fetch has no `q` and the full list is rendered.
  - AC-9: `[]` with empty vs non-empty search shows the right `#empty` text.
  - AC-12 and AC-13: `confirm` true gives a DELETE and a list refresh; false gives no DELETE.
  - AC-16: title `<script>alert(1)</script>` is shown as text, no `script` element created by rendering; static check that `src/public/app.js` has no `innerHTML`.
  - n-3: clicking View shows the detail with ingredients and instructions text and prep time (FR-5).
  - n-4: `index.html` has no inline `<script>` with content, no `<style>` element, and no element with a `style` attribute.
  - NFR-3: each input and textarea has an associated `<label>`.
  - FR-2: a 400 response with `fields` shows inline errors.
  - Stale-response guard: an older response resolving late is not rendered.
- Verify: `npx jest tests/ui.test.js`.

### T-15 Perf smoke test (tests/perf.test.js)
- n-2: `const run = process.env.RUN_PERF ? describe : describe.skip;`. Seed 1,000 rows in `:memory:`, assert list and search each take under 500 ms.
- Verify: `npx jest tests/perf.test.js` shows skipped. On PowerShell, `$env:RUN_PERF=1; npx jest tests/perf.test.js` passes.

### T-16 Full verification and doc sync
- Run `npm test` (all green, perf skipped), then `RUN_PERF=1` run once. Run `npm start` and do a manual smoke: add, search, edit, delete, restart server and see the data persist; check 360 px layout.
- Update the 02_architecture.md section 10 Code Sync Log with the tasks and files, and the architecture folder layout if it drifted.
- Verify: `git status` shows no `node_modules/` or `data/*.sqlite*`.

## 4. Dependency Order
```
T-1 -> T-2 -> T-4 --------\
T-1 -> T-3 ----------------> T-5 -> T-6 -> T-7
                               T-6 -> T-8 -> T-9
                                      T-8 -> T-10
T-3  -> T-11
T-6, T-8 -> T-12
T-2, T-4 -> T-13
T-10 -> T-14
T-6  -> T-15
all  -> T-16
```
Linear execution order: T-1, T-2, T-3, T-4, T-5, T-6, T-7, T-8, T-9, T-10, T-11, T-12, T-13, T-14, T-15, T-16.

File ownership (planned layout): package.json T-1; .gitignore T-1; src/db/database.js T-2; src/validation.js T-3; src/db/recipeRepository.js T-4; src/routes/recipes.js T-5; src/app.js T-6; src/server.js T-7; src/public/index.html T-8; src/public/styles.css T-9; src/public/app.js T-10; tests/validation.test.js T-11; tests/api.recipes.test.js T-12; tests/persistence.test.js T-13; tests/ui.test.js T-14; tests/perf.test.js T-15; `data/` is created at runtime by T-2 and ignored by T-1.

FR coverage: FR-1 T-3/4/5/10; FR-2 T-3/5/10; FR-3 T-3/5; FR-4 T-4/5/10; FR-5 T-4/5/10; FR-6 T-3/4/5/10; FR-7 T-3/4/10; FR-8 T-10; FR-9 T-3/4/5/10; FR-10 T-4/5/6; FR-11 T-4/5/10; FR-12 T-10; FR-13 T-2; FR-14 T-6/8/10.

## 5. Test Plan Mapping
| AC / requirement | Behaviour | Test file | Task |
|---|---|---|---|
| AC-1..AC-3 | Create, validation errors | api.recipes.test.js, validation.test.js | T-12, T-11 |
| AC-4..AC-7, AC-10, AC-11 | List, detail, search, update, delete, 404 | api.recipes.test.js | T-12 |
| AC-8 | Clear search restores list | ui.test.js | T-14 |
| AC-9 | Empty-state texts | ui.test.js | T-14 |
| AC-12 | Confirm accepted deletes | ui.test.js | T-14 |
| AC-13 | Confirm cancelled, no DELETE | ui.test.js | T-14 |
| AC-14 | Persistence after reopen | persistence.test.js | T-13 |
| AC-15 | `GET /` serves UI | api.recipes.test.js | T-12 |
| AC-16 | XSS inert, no `innerHTML` | ui.test.js | T-14 |
| FR-5 UI (n-3) | Detail view shows ingredients and instructions | ui.test.js | T-14 |
| CSP (n-4) | No inline script/style | ui.test.js | T-14 |
| NFR-2 | List and search under 500 ms | perf.test.js (RUN_PERF=1) | T-15 |
| NFR-3 | Labels (automated), 360 px (manual) | ui.test.js, T-16 manual | T-14, T-16 |
| NFR-7 | textContent, prepared statements, escape | ui.test.js, api.recipes.test.js | T-14, T-12 |
| q hardening, 413, order of checks | Edge cases | api.recipes.test.js | T-12 |
| prepTime boundaries | Validation | validation.test.js | T-11 |

## 6. Definition of Done
- All 16 tasks complete and each verification step passes.
- `npm install`, `npm start` (http://localhost:3000, bound to 127.0.0.1) and `npm test` work from a clean checkout. Perf test is skipped unless `RUN_PERF=1`.
- Every FR-1..FR-14 has working code and at least one passing test; every AC maps to a passing test, except the 360 px check, which is recorded as manual.
- `src/public/app.js` has no `innerHTML`; `index.html` has no inline script or style.
- `.gitignore` excludes `node_modules/`, `data/*.sqlite*` and `coverage/`; no DB files committed.
- 02_architecture.md Code Sync Log updated for all `src/` and `tests/` changes.
