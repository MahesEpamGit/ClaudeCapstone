# Skill: Requirements Extraction

Used by: `requirements-agent`

## Purpose
Turn a free-form user story into structured, testable requirements.

## Procedure
1. **Parse the story** into: Actor ("As a ..."), Goal ("I want ..."), Benefit ("so that ..."), and any constraints.
2. **Identify entities and attributes** (nouns) and **operations** (verbs). Map CRUD verbs to functional requirements.
3. **Write functional requirements** as `FR-n: The system shall <verb> <object> [condition]`. One behavior per requirement.
4. **Write non-functional requirements** as `NFR-n` covering: runtime/port, persistence, usability, security, portability.
5. **Write acceptance criteria**:
   ```
   AC-n (FR-x): Given <context>, When <action>, Then <observable result>
   ```
   Include at least one happy path and one failure/validation case per FR.
6. **Record assumptions** for anything ambiguous, choosing the simplest sensible default.
7. **Build a traceability table** FR → AC.

## Quality Checklist
- [ ] Each requirement is atomic, unambiguous, and testable
- [ ] No implementation details (no framework or table names)
- [ ] Every FR has ≥ 1 acceptance criterion
- [ ] Validation rules are explicit (required fields, limits)
- [ ] Out-of-scope items are listed

## Example
Story fragment: "add new recipes with title, ingredients, instructions, and prep time"

- `FR-1`: The system shall allow the user to create a recipe with title, ingredients, instructions, and prep time.
- `AC-1 (FR-1)`: Given valid recipe data, When the user submits the form, Then the recipe is saved and appears in the list.
- `AC-2 (FR-1)`: Given a missing title, When the user submits, Then the system rejects the request with a validation message.
