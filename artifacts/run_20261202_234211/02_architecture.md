# 02 - Architecture: Personal Recipe Collection Manager

Revision: iteration 1 (applies 03_design_review.md M-1..M-4, m-1, m-2, and m-3..m-8 where cheap).

## 1. Overview & Goals
A single-process Node.js + Express app that serves a plain HTML/CSS/JS single-page UI and a JSON REST API under `/api`. Recipes are persisted in SQLite at `data/database.sqlite` (auto-created on first start). Served at http://localhost:3000 (bound to 127.0.0.1 by default, see section 7).

Goals: satisfy FR-1..FR-14 and NFR-1..NFR-8 with minimal moving parts: no framework, no ORM, no build step, `npm install` + `npm start` only.

Stack decisions:
- Runtime: Node.js 22 (`"engines": { "node": ">=22" }` in package.json), Express 4.
- DB driver: `better-sqlite3` (synchronous, prebuilt binaries for Node 22 on Windows/macOS/Linux, so no compiler is normally needed). There is no supported fallback driver; see D1.
- Tests: Jest + Supertest; `jest-environment-jsdom` (devDependency) for UI tests.
- Search: server-side via `GET /api/recipes?q=`.
- `src/app.js` exports a `createApp` factory without listening; `src/server.js` is the only place that calls `listen`.

Assumptions added by review: search is case-insensitive for ASCII only (SQLite `LIKE`); non-ASCII letters match case-sensitively (e.g. "ÉCLAIR" will not match "éclair"). Accepted as out of scope. `prepTime` upper bound of 100000 minutes is a design assumption (not in requirements).

## 2. Component Diagram

```mermaid
flowchart LR
  Browser["Browser UI<br/>src/public (index.html, styles.css, app.js)"]
  subgraph Node["Node.js process (src/server.js)"]
    App["Express app (src/app.js)<br/>json, api router, api 404, static, error handler"]
    Routes["Routes (src/routes/recipes.js)"]
    Val["Validation (src/validation.js)"]
    Repo["Data access (src/db/recipeRepository.js)"]
    DB["Connection + schema init (src/db/database.js)"]
  end
  File[("data/database.sqlite")]
  Browser -- "fetch /api/recipes" --> App
  App --> Routes
  Routes --> Val
  Routes --> Repo
  Repo --> DB
  DB --> File
  App -- "static files" --> Browser
```

Search sequence:

```mermaid
sequenceDiagram
  participant U as User
  participant UI as app.js
  participant API as GET /api/recipes?q=
  participant R as recipeRepository
  U->>UI: types "pan" (debounced 250 ms)
  UI->>UI: requestId = ++counter
  UI->>API: fetch ?q=pan
  API->>R: list("pan")
  R-->>API: rows (parameterized LIKE)
  API-->>UI: 200 [recipes]
  UI->>UI: render only if requestId === counter
  UI-->>U: render list or empty state
```

## 3. Folder Structure
```
package.json              scripts: start, test; engines node>=22; jest config (testEnvironment: node;
                          ui test overrides via docblock). devDependencies: jest, supertest,
                          jest-environment-jsdom
src/
  server.js               entry: createApp({dbPath: data/database.sqlite})
                          .listen(PORT || 3000, HOST || '127.0.0.1')
  app.js                  exports { createApp } (no listen)
  routes/
    recipes.js            /api/recipes router factory (takes repository)
  validation.js           validateRecipeInput(body) -> { valid, errors, value }
                          validateQuery(q) -> { ok, value | error }
  db/
    database.js           openDatabase(path): mkdir parent, open, run schema, return db
    recipeRepository.js   createRepository(db): list(q), get(id), create, update, remove
  public/
    index.html
    styles.css
    app.js                UI logic (no framework, no innerHTML)
tests/
  api.recipes.test.js     Supertest: CRUD, validation, search, q hardening, 404, 413, GET /
  validation.test.js      unit tests for validators (incl. prepTime boundaries)
  persistence.test.js     reopen DB file, data still present
  ui.test.js              @jest-environment jsdom, mocked fetch, loads src/public/index.html + app.js
  perf.test.js            optional smoke: seed 1,000 rows, list and search < 500 ms
data/                     database.sqlite created at runtime (gitignored)
.gitignore                node_modules/, data/*.sqlite*, coverage/
```

Test isolation: `createApp({ dbPath })` builds the DB connection, repository, router, and Express app. Tests call `createApp({ dbPath: ':memory:' })` for isolated state, or a temp file path for the persistence test, so they never touch the real DB file or open a port. `createApp` returns the Express app and attaches the DB handle as `app.locals.db` so tests can close it.

UI test approach (`tests/ui.test.js`, first line `/** @jest-environment jsdom */`): read `src/public/index.html` into `document.documentElement.innerHTML`-equivalent via `document.write`/`DOMParser` in test setup (test code only), set `global.fetch = jest.fn()` returning canned JSON responses, set `window.confirm = jest.fn()`, then `require('../src/public/app.js')` (it must run on `DOMContentLoaded` or be re-evaluated per test using `jest.isolateModules`). `app.js` must therefore not depend on a bundler and must reference `fetch`/`confirm` at call time, not capture them at load. Use `jest.useFakeTimers()` to advance the 250 ms debounce.

## 4. Data Model / SQLite Schema
Created idempotently at startup by `database.js` (parent directory `data/` created with `fs.mkdirSync({recursive:true})`; skipped for `:memory:`).

```sql
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS recipes (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  title        TEXT    NOT NULL CHECK (length(trim(title)) > 0 AND length(title) <= 200),
  ingredients  TEXT    NOT NULL CHECK (length(trim(ingredients)) > 0),
  instructions TEXT    NOT NULL CHECK (length(trim(instructions)) > 0),
  prep_time    INTEGER NOT NULL CHECK (prep_time >= 0),
  created_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
```

Notes:
- No secondary index: `LIKE '%x%'` cannot use a title index, so a full scan is used. 1,000 rows with a table scan is well within NFR-2; no FTS needed.
- Default list order: `ORDER BY created_at DESC, id DESC` (newest first, A6).
- Search SQL: `WHERE title LIKE @p ESCAPE '\' OR ingredients LIKE @p ESCAPE '\'` where `@p = '%' + escapeLike(q) + '%'`. SQLite `LIKE` is case-insensitive for ASCII only (accepted limitation, see section 1). `%`, `_`, `\` in user input are escaped so they match literally.
- `updated_at` is set explicitly in the UPDATE statement.
- Row to JSON mapping: `prep_time -> prepTime`, `created_at -> createdAt`, `updated_at -> updatedAt`.

## 5. API Specification
Base path `/api`. JSON in and out (`Content-Type: application/json`). Recipe object:
`{ id, title, ingredients, instructions, prepTime, createdAt, updatedAt }`.

| Method | Path | Request | Success | Errors | FR |
|---|---|---|---|---|---|
| GET | `/api/recipes` | optional query `q` (string, max 200 chars) | 200 `[Recipe, ...]` (may be `[]`) | 400 validation_error (bad `q`), 500 | FR-4, FR-6, FR-7, FR-8 |
| GET | `/api/recipes/:id` | none | 200 `Recipe` | 400 invalid_id, 404 | FR-5, FR-10 |
| POST | `/api/recipes` | `{ title, ingredients, instructions, prepTime }` | 201 `Recipe` + `Location: /api/recipes/:id` | 400 validation_error / invalid_json, 413 | FR-1, FR-2, FR-3 |
| PUT | `/api/recipes/:id` | same body as POST (full replace, all four fields required) | 200 updated `Recipe` | 400 invalid_id / validation_error / invalid_json, 404, 413 | FR-9, FR-10 |
| DELETE | `/api/recipes/:id` | none | 204 no body | 400 invalid_id, 404 | FR-11, FR-10 |

Behaviour details:
- `q` handling (M-3), implemented by `validateQuery` before the repository is called:
  1. Missing or `undefined`: full list.
  2. Array (`?q=a&q=b`): the first element is used; if that element is not a string, 400.
  3. Object (`?q[x]=1`) or any other non-string type: 400 `validation_error` with `fields.q = "q must be a string"`.
  4. String: trimmed; empty after trim returns the full list (FR-7); longer than 200 chars (after trim) returns 400 `validation_error` with `fields.q = "q must be at most 200 characters"`.
  5. Matches title or ingredients, case-insensitive (ASCII) substring.
  Never a 500 for any `q` shape.
- Check order per endpoint (all stop at first failing step):
  - GET `/:id` and DELETE `/:id`: (1) id format, 400 `invalid_id`; (2) existence, 404 `not_found`.
  - PUT `/:id`: (1) id format, 400 `invalid_id`; (2) body validation, 400 `validation_error`; (3) existence, 404 `not_found`. Tests for 404 on PUT must therefore send a valid body.
  - POST: (1) body parse (400 `invalid_json` / 413 `payload_too_large`); (2) body validation, 400 `validation_error`.
- `:id` must match `/^[1-9]\d*$/`; otherwise 400 `invalid_id`. A well-formed id that does not exist returns 404 (AC-11).
- Validation rules (`validation.js`):
  - `title`, `ingredients`, `instructions`: must be strings, non-blank after trim; title max 200 chars. Stored trimmed.
  - `prepTime`: required; must be a JSON number, or a string of digits only (lenient for form input), that is an integer >= 0 and <= 100000. Rejects negative, fractional, NaN, null, booleans, empty string. Error message: "Prep time must be a whole number of minutes (0 to 100000)". Boundary tests: 0 ok, 100000 ok, 100001 rejected, "12" ok, "1.5" rejected, "-1" rejected, "" rejected.
  - All field errors are collected, not just the first.
- Error format (all errors):
  ```json
  { "error": { "code": "validation_error", "message": "Validation failed",
               "fields": { "title": "Title is required", "prepTime": "Prep time must be a whole number of minutes (0 to 100000)" } } }
  ```
  `code` is one of `validation_error` (400), `invalid_id` (400), `invalid_json` (400), `not_found` (404), `payload_too_large` (413), `internal_error` (500). `fields` is present only for `validation_error`.
- Unknown routes under `/api` return 404 `not_found` JSON. Malformed JSON body returns 400 `invalid_json`. Body over 100kb (body-parser error `entity.too.large`) returns 413 `payload_too_large`. Both are mapped in the final error middleware by `err.type`.
- Middleware order in `createApp`: security headers, `express.json({limit:'100kb'})`, `/api/recipes` router, `/api` 404 handler, `express.static(src/public)`, error handler. No catch-all static fallback is registered, so unknown `/api/*` always yields JSON 404.

## 6. Frontend Design
Single page `src/public/index.html` served at `/` by `express.static`. No framework; `app.js` uses `fetch`.

Layout and components:
- Header with app title and "Add recipe" button.
- Search bar: `<input type="search" id="search">` with label; debounced 250 ms, calls `GET /api/recipes?q=...` (value `encodeURIComponent`-encoded); clearing it reloads the full list (FR-6, FR-7). Stale-response guard (m-5): a module-level `requestId` counter is incremented per list request; a response is rendered only if its id equals the latest, so out-of-order responses are discarded.
- Recipe list: `<ul>` of cards, each showing title and "N min" prep time, with View/Edit/Delete buttons (FR-4).
- Empty state: `<p id="empty">` shown when result is empty, with different text for no recipes ("No recipes yet. Add your first one.") vs no match ("No recipes match your search.") (FR-8). "No match" text is used when the current search term is non-empty.
- Detail section: title, prep time, ingredients (`white-space: pre-wrap`), instructions (FR-5).
- Recipe form (shared for add and edit): labelled fields Title, Ingredients (textarea), Instructions (textarea), Prep time in minutes (`type=number min=0 step=1`); every input has an associated `<label for>`. Inline error text per field (`aria-live=polite`), populated from `error.fields` of 400 responses, plus lightweight client-side checks mirroring the server. The server remains authoritative (FR-1, FR-2, FR-3, FR-9).
- Delete: `window.confirm("Delete this recipe?")` before `DELETE`; cancel does nothing (FR-11, FR-12).
- Views (list, detail, form) are toggled by showing/hiding sections; no router needed.

Rendering safety: all user text is inserted with `textContent` / `createElement`, never `innerHTML` (NFR-7, AC-16). Enforced by a static test asserting `src/public/app.js` contains no `innerHTML`, plus a jsdom test rendering a title of `<script>alert(1)</script>` as literal text.

Styling: `styles.css`, system font stack, single column with `max-width: 720px`, responsive down to 360 px via flexible widths and a `@media (max-width: 480px)` rule stacking buttons; visible focus states and sufficient contrast (NFR-3). The 360 px viewport check is a manual verification item.

### 6.1 AC-to-Test Traceability (M-1)
AC numbers refer to 01_requirements.md. Test files: API = `tests/api.recipes.test.js`, VAL = `tests/validation.test.js`, PER = `tests/persistence.test.js`, UI = `tests/ui.test.js`, PERF = `tests/perf.test.js`.

| AC | Behaviour | Verified by |
|---|---|---|
| AC-1..AC-3, AC-4..AC-7, AC-10, AC-11 | Create, validation errors, list, detail, search, update, delete, 404 | API (Supertest) plus VAL for rule detail |
| AC-8 | Clearing search restores full list | UI: type term, clear, advance timers, assert fetch called without `q` and full list rendered |
| AC-9 | Empty-state texts (no recipes / no match) | UI: mock `[]` with empty and non-empty search, assert `#empty` text |
| AC-12 | Delete confirm accepted | UI: `confirm` returns true, assert `DELETE` fetch called and list refreshed |
| AC-13 | Delete confirm cancelled | UI: `confirm` returns false, assert no `DELETE` fetch |
| AC-14 | Data persists after restart | PER: write to temp file, close, reopen, read |
| AC-15 | UI loads at `/` | API: `GET /` returns 200, `text/html`, body contains the search input and form |
| AC-16 | XSS text rendered inert | UI: title `<script>alert(1)</script>` shows as text, no `script` element created; static check: no `innerHTML` in `public/app.js` |
| NFR-2 | List and search < 500 ms at 1,000 rows | PERF (optional smoke) |
| NFR-3 | Labelled inputs, 360 px layout | UI: every input/textarea has an associated label; 360 px viewport is a manual check |
| q hardening | `?q=a&q=b` (first value used), `?q[x]=1` (400), 201-char `q` (400), 200-char `q` (200) | API |
| 413 | Body over 100kb returns 413 `payload_too_large` | API |

## 7. Security & Error Handling
| Risk | Mitigation |
|---|---|
| Network exposure (M-2) | `server.js` calls `listen(PORT, HOST)` with `HOST = process.env.HOST \|\| '127.0.0.1'`, so the unauthenticated API is reachable only from the local machine by default. `http://localhost:3000` still works. Setting `HOST=0.0.0.0` is an explicit opt-in |
| SQL injection | better-sqlite3 prepared statements with bound parameters only; LIKE wildcard escaping; no string-concatenated SQL |
| XSS | `textContent` rendering in frontend; JSON responses only from API; headers `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'self'` set in app middleware |
| Invalid input | Central `validation.js` used by POST and PUT; `validateQuery` for `q` (type check, length cap 200); DB CHECK constraints as second line of defence |
| Oversized payloads | `express.json({ limit: '100kb' })`; overflow returns 413 `payload_too_large` |
| Concurrency | better-sqlite3 is synchronous and single-process, so statements are serialized; WAL mode; single-user scope. Update/delete use one statement and check `changes` to detect missing rows |
| Stale UI responses | Request counter in `app.js` discards superseded search responses |
| Unhandled errors | Final Express error middleware returns the standard JSON error (maps body-parser `entity.parse.failed` to 400 and `entity.too.large` to 413) and logs to console; no stack traces sent to client |
| Data loss on restart | File-backed DB at `data/database.sqlite`; schema creation is `IF NOT EXISTS` |
| Native install problems | better-sqlite3 ships prebuilt binaries for Node 22+. `engines` pins `node >=22`. No tested fallback; switching to `node:sqlite` would be an untested manual contingency |

No authentication or CORS is configured (single user, same-origin, localhost-only by default, per A1).

## 8. Design Decisions
| # | Decision | Rationale | Rejected alternatives |
|---|---|---|---|
| D1 | `better-sqlite3`, Node >=22 pinned in `engines` | Prebuilt binaries for Node 22 on Windows; synchronous API is simple and fast for the scale; works well with Jest. Single driver, no fallback, to keep code and tests honest | `sqlite3` (callback API, more complex code, more native-build friction); `node:sqlite` (experimental, Jest module resolution unreliable, so not used even as a fallback); ORMs (over-engineering) |
| D2 | Server-side search via `?q=` | Single source of truth, easily tested with Supertest (NFR-8), scales better than client filtering | Client-side filtering (search logic untested by API tests) |
| D3 | `createApp({ dbPath })` factory in `app.js`; `server.js` only listens | Tests import without opening a port or the real DB; in-memory DB for isolation | Module-level singleton app and DB (shared state between tests) |
| D4 | PUT as full replace with same validation as POST | Matches FR-9; simple | PATCH partial updates (extra rules, not required) |
| D5 | Ingredients as a single text field | Per A3; simplest; easy substring search | Separate ingredients table (out of scope) |
| D6 | Plain JS SPA with show/hide views | NFR-6; no build step | Multi-page server-rendered HTML; frontend frameworks |
| D7 | Newest-first ordering | Consistent with A6 | Alphabetical |
| D8 | Port from `process.env.PORT` (default 3000), host from `process.env.HOST` (default `127.0.0.1`) | NFR-1 with flexibility; safe by default for an unauthenticated API | Hard-coded port; binding all interfaces by default |
| D9 | `window.confirm` for delete confirmation | Meets FR-12 simply | Custom modal (extra code) |
| D10 | jsdom UI tests with mocked `fetch` | Gives automated coverage of UI ACs (AC-8, 9, 12, 13, 16) without a browser or E2E tool | Playwright/Cypress (heavy, violates minimal stack); manual-only UI checks |
| D11 | No title index | `LIKE '%x%'` cannot use it; a scan of 1,000 rows meets NFR-2 | `COLLATE NOCASE` index (unused, adds write cost); FTS5 (over-engineering) |
| D12 | `q` hardened: first array value, 400 for objects, 200-char cap | Prevents 500s and unpredictable binds | Passing `req.query.q` straight through |

## 9. Requirement Traceability
| FR / NFR | Component | Endpoint / artefact | Tests |
|---|---|---|---|
| FR-1 | validation.js, recipeRepository.create, form UI | POST /api/recipes | API, VAL |
| FR-2 | validation.js, form error display | POST /api/recipes (400 `fields`) | API, VAL, UI |
| FR-3 | validation.js (prepTime rule), DB CHECK | POST, PUT (400) | VAL, API |
| FR-4 | recipeRepository.list, list UI | GET /api/recipes | API, UI |
| FR-5 | recipeRepository.get, detail UI | GET /api/recipes/:id | API |
| FR-6 | recipeRepository.list(q), validateQuery, search input | GET /api/recipes?q= | API, UI |
| FR-7 | list(q) with empty q, search clear handler | GET /api/recipes | API, UI |
| FR-8 | Empty-state element in UI | GET /api/recipes (returns `[]`) | UI |
| FR-9 | recipeRepository.update, validation.js, edit form | PUT /api/recipes/:id | API |
| FR-10 | routes error handling, repository `null` / `changes===0` | GET/PUT/DELETE /api/recipes/:id (404) | API |
| FR-11 | recipeRepository.remove, delete button | DELETE /api/recipes/:id | API, UI |
| FR-12 | `window.confirm` in public/app.js | none (client-side) | UI |
| FR-13 | database.js file-backed SQLite | `data/database.sqlite` | PER |
| FR-14 | src/public UI | all endpoints above; `GET /` | API (GET /), UI |
| NFR-1 | server.js | PORT default 3000, HOST default 127.0.0.1 | manual |
| NFR-2 | Synchronous prepared statements, table scan | list/search | PERF (optional) |
| NFR-3 | styles.css, labelled form | UI | UI (labels), manual (360 px) |
| NFR-4 | database.js | `data/database.sqlite` | PER |
| NFR-5 | better-sqlite3 prebuilt, `engines`, npm scripts | `npm install`, `npm start` | manual |
| NFR-6 | Stack choices | package.json | n/a |
| NFR-7 | textContent rendering, prepared statements, CSP | UI, repository | UI, static no-innerHTML check |
| NFR-8 | tests/ directory | Supertest and jsdom suites | all |

## 10. Code Sync Log
| Date | Code change | Artifact section updated |
|---|---|---|
| 2026-12-02 | Stage 5 T-1..T-10: created package.json, .gitignore, src/db/database.js, src/validation.js, src/db/recipeRepository.js, src/routes/recipes.js, src/app.js, src/server.js, src/public/index.html, styles.css, app.js | Sections 3, 4, 5, 6, 7 match code (no behavioural drift) |
| 2026-12-02 | Deviation: `.gitignore` also lists `coverage/` (per 04 plan); `package-lock.json` is committed; dependency ranges pinned as better-sqlite3 ^12, express ^4, jest ^29, jest-environment-jsdom ^29, supertest ^7 | Section 3 (.gitignore line) and Section 1 (stack) |
| 2026-12-02 | Deviation: a non-object JSON body (null, array, scalar) yields 400 `validation_error` with `fields.body = "Request body must be a JSON object"` | Section 5 (validation rules) |
| 2026-12-02 | Stage 6 review: no src/ changes (no Critical/Major findings); 3 Minor items logged in 06_review_report.md | None needed |
| 2026-12-02 | Deviation: UI adds a `#list-error` paragraph (list load failure), `#err-form` (non-field save errors) and a "Back to list" button in the detail view; Add/Edit/Cancel/Save ids are `add-btn`, `save-btn`, `cancel-btn`, `detail-back` | Section 6 (components) |
| 2026-12-02 | Stage 7: added tests/validation.test.js, api.recipes.test.js, persistence.test.js, ui.test.js, perf.test.js (T-11..T-15) | Section 8/9 test mapping holds; no drift |
| 2026-12-02 | Stage 7 src fix R-1: src/app.js error handler now maps any other 4xx body-parser error (for example 415 unsupported content-encoding) to JSON `{error:{code:'bad_request',message:'Bad request'}}` with the original status instead of a 500 | Section 5/6 (error handling): extra 4xx fallback before the 500 branch |
