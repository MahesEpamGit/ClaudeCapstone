# Skill: Code Generation

Used by: `implementation-agent`, `review-agent` (when fixing)

## Purpose
Write clean, secure, minimal code that implements the plan and architecture exactly.

## Conventions
- **Language/runtime**: Node.js (CommonJS unless the plan says otherwise), Express.
- **Database**: SQLite file at `data/database.sqlite`; create the `data/` folder and schema automatically on startup.
- **Structure**: follow the folder layout from `02_architecture.md`; export `app` from `app.js`, call `listen` only in `server.js`.
- **Port**: 3000, overridable with `process.env.PORT`.

## Rules
1. **SQL**: parameterized statements only; never concatenate user input.
2. **Validation**: validate type, presence, and length on every write endpoint; return `400` with `{ "error": "..." }`.
3. **Errors**: unknown id → `404`; unexpected failure → centralized handler returning `500` without stack traces.
4. **Frontend**: build DOM with `textContent` (or escape) — never inject user data via `innerHTML`.
5. **Scope**: implement only the requirements; no speculative features.
6. **Style**: small functions, descriptive names, comments only where intent is non-obvious.
7. **Config**: no secrets in code; add `node_modules/` and `data/*.sqlite` to `.gitignore`.
8. **package.json**: scripts `start` (`node src/server.js`) and `test` (`jest`).

## Procedure
1. Implement one plan task at a time.
2. After each task, run it (start server or call endpoint) to verify.
3. After any change in `src/`, run the Documentation Sync procedure (`doc_sync.md`).

## Quality Checklist
- [ ] Server starts with no errors and creates the DB if absent
- [ ] All endpoints in the API spec exist and match status codes
- [ ] No string-built SQL, no `innerHTML` with user data
- [ ] Code matches names and paths in the architecture
