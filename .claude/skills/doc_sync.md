# Skill: Documentation Sync

Used by: `orchestrator-agent`, `implementation-agent`, `review-agent`, `verification-agent`, `pull-request-agent`

## Purpose
Keep the markdown artifacts in `artifacts/run_TIMESTAMP/` in 100% agreement with the code in `src/` and `tests/`.

## Trigger
Run this procedure **immediately** after any file in `src/` or `tests/` is **created, modified, or deleted** — at any stage, including fixes made during review and verification.

## Artifact Mapping

| Change in | Update artifact | Sections to update |
|-----------|-----------------|--------------------|
| `src/` routes, schema, structure, or components | `02_architecture.md` | Folder Structure, Data Model, API Specification, Frontend Design, Code Sync Log |
| any file in `src/` | `05_implementation_summary.md` | File Inventory, Task Status, Deviations, How to Run, Code Sync Log |
| any file in `tests/`, or `src/` behavior that tests cover | `07_verification_report.md` | Test Inventory, Criteria Matrix, Test Run Output, Gaps, Code Sync Log |

## Procedure
1. **Detect the change**: list files added, modified, deleted (`git status` / `git diff --stat`, or your own edit record).
2. **Classify** each change: new file, behavior change, API change, schema change, structure change, test change, deletion.
3. **Update the mapped artifacts** per the table. Edit existing sections; do not append duplicate sections.
4. **Verify facts against the code**: re-read the changed files so endpoints, field names, paths, and commands in the docs match exactly.
5. **Re-run tests** if `src/` or `tests/` changed, and refresh `07_verification_report.md` with real results.
6. **Append a Code Sync Log row** to each updated artifact:

   | Timestamp | Change | Files | Sections Updated |
   |-----------|--------|-------|------------------|
   | 2026-01-01 12:00 | Added `DELETE /api/recipes/:id` | `src/routes/recipes.js` | API Specification, File Inventory |

7. **Deletions**: remove references to deleted files from inventories and diagrams; log the removal.

## Sync Checklist (must pass before Stage 8)
- [ ] Every file in `src/` appears in the `05` File Inventory; no deleted files are listed
- [ ] Every endpoint in code appears in the `02` API Specification, and vice versa
- [ ] Schema in `02` matches the DDL in code
- [ ] Every test file in `tests/` appears in the `07` Test Inventory
- [ ] Test counts and results in `07` match the latest `npm test` run
- [ ] "How to Run" commands work as written
- [ ] Each updated artifact has a new Code Sync Log row

## Rules
- Documentation updates are mandatory, not optional, and happen in the same step as the code change.
- Never document behavior that does not exist in the code; never leave implemented behavior undocumented.
- If code and docs disagree, the code is the source of truth — fix the docs (or fix the code deliberately and log it).
- Do not edit earlier-stage artifacts (`01`, `03`, `04`, `06`) as part of sync; note discrepancies in the `05` Deviations section instead.
