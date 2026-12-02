# Skill: Test Generation

Used by: `verification-agent`

## Purpose
Generate automated Jest + Supertest tests that prove each acceptance criterion.

## Conventions
- Test files live in `tests/` and are named `<area>.test.js`.
- Import the Express `app` (not the running server) and use `supertest(app)`.
- Use an **isolated database** (in-memory or a temp file set via env var before requiring the app). Never use `data/database.sqlite`.
- Reset database state in `beforeEach`; close connections in `afterAll`.

## Procedure
1. List acceptance criteria from `01_requirements.md`.
2. For each endpoint write tests for:
   - **Success** (correct status code and body)
   - **Validation failure** (`400`, missing/invalid fields)
   - **Not found** (`404` for unknown id)
   - **Edge cases** (empty list, search with no matches, special characters)
3. Cover the full CRUD lifecycle in at least one end-to-end style test (create → read → update → delete → confirm gone).
4. Test search (`?q=`) matches title and ingredients as specified.
5. Name tests with the criterion ID: `it('AC-1: creates a recipe with valid data', ...)`.
6. Run `npm test`; record counts and coverage in `07_verification_report.md`.

## Rules
- Tests must be deterministic and independent of order.
- Assert on behavior (status, body, persisted state), not implementation details.
- A failing test is reported, not deleted or weakened to pass.
- Any new or changed test file triggers Documentation Sync (`doc_sync.md`).

## Quality Checklist
- [ ] Every acceptance criterion maps to ≥ 1 test
- [ ] Positive and negative cases for each write endpoint
- [ ] Test DB is isolated from the real DB
- [ ] `npm test` passes from a clean checkout
