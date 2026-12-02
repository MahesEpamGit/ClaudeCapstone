# Skill: Architecture Design

Used by: `architecture-agent`, `design-review-agent`

## Purpose
Produce a simple, implementable design for the default stack: Node.js + Express, SQLite, HTML/CSS/JS, Jest + Supertest.

## Procedure
1. **Layering**: routes (HTTP) → data access (SQL) → SQLite. Keep business validation in one place.
2. **Folder layout** (default):
   ```
   src/
     server.js        # starts listening (port 3000)
     app.js           # builds and exports Express app (testable)
     db.js            # opens SQLite, creates schema if missing
     routes/          # one file per resource
     public/          # index.html, styles.css, app.js
   tests/             # Jest + Supertest
   data/              # database.sqlite (auto-created, git-ignored)
   ```
3. **Schema**: define tables with types, `PRIMARY KEY`, `NOT NULL`, timestamps; include DDL as SQL.
4. **REST API**: for each resource define `GET /api/<r>`, `GET /api/<r>/:id`, `POST`, `PUT /:id`, `DELETE /:id`; list supports `?q=` for search. Specify request/response JSON, status codes (200, 201, 204, 400, 404, 500), and error shape `{ "error": "message" }`.
5. **Frontend**: static single page served by Express; list, search box, add/edit form, delete action; uses `fetch` against the API.
6. **Cross-cutting**: parameterized queries, input validation, output escaping, centralized error handler, `PORT` env override.
7. **Diagrams**: at least one Mermaid diagram (component or sequence).
8. **Decisions**: record each non-obvious choice with the alternative considered.

## Quality Checklist
- [ ] Every FR maps to an endpoint/component
- [ ] Field names are identical across schema, API, and UI
- [ ] DB auto-creation is specified
- [ ] `app` is exported separately from `listen` for testing
- [ ] No unnecessary components (no auth, ORM, or build step unless required)
