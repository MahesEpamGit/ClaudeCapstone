# 01 - Requirements: Personal Recipe Collection Manager

## 1. Overview
A single-user web application for managing a personal recipe collection. The user can create, view (in a searchable list), update, and delete recipes. Each recipe has a title, ingredients, instructions, and prep time. The app is served on localhost:3000 with a clean web interface. Recipes persist between restarts.

## 2. Actors & Goals
| Actor | Goals |
|---|---|
| User (sole actor, no authentication) | Add recipes; browse all recipes; search recipes; edit recipe details; delete unwanted recipes |

## 3. Functional Requirements
- FR-1: The system shall allow the user to create a recipe by providing a title, ingredients, instructions, and prep time.
- FR-2: The system shall reject creation of a recipe when title, ingredients, or instructions is missing or blank, and shall report which field is invalid.
- FR-3: The system shall reject a prep time that is not a non-negative whole number of minutes.
- FR-4: The system shall display all stored recipes in a list showing at least the title and prep time of each recipe.
- FR-5: The system shall allow the user to view the full details (title, ingredients, instructions, prep time) of a single recipe.
- FR-6: The system shall provide a search input that filters the displayed recipe list to recipes whose title or ingredients contain the entered text, case-insensitively.
- FR-7: The system shall show the full list again when the search input is cleared.
- FR-8: The system shall show an empty-state message when no recipes exist or no recipes match the search.
- FR-9: The system shall allow the user to update the title, ingredients, instructions, and prep time of an existing recipe, applying the same validation as FR-2 and FR-3.
- FR-10: The system shall return a not-found error when the user attempts to view, update, or delete a recipe that does not exist.
- FR-11: The system shall allow the user to delete a recipe, after which it no longer appears in the list.
- FR-12: The system shall ask the user for confirmation before deleting a recipe.
- FR-13: The system shall persist recipes so that they remain available after the application restarts.
- FR-14: The system shall provide a web user interface in which all of FR-1 to FR-12 can be performed without using the API directly.

## 4. Non-Functional Requirements
- NFR-1 (Host/Port): The application shall be reachable at http://localhost:3000.
- NFR-2 (Performance): List, search, create, update, and delete operations shall complete within 500 ms for up to 1,000 recipes on a typical developer machine.
- NFR-3 (Usability): The interface shall be clean and simple, usable on desktop and mobile viewport widths (at least 360 px), with labelled form fields and visible validation messages.
- NFR-4 (Persistence): Data shall be stored in a SQLite database file at `data/database.sqlite`.
- NFR-5 (Portability): The application shall run on Windows, macOS, and Linux with Node.js, using `npm install` and `npm start` only.
- NFR-6 (Technology): Node.js + Express backend, plain HTML/CSS/JavaScript frontend (no framework), Jest + Supertest for tests.
- NFR-7 (Security): User-supplied text shall be rendered safely in the UI (no script injection) and database queries shall be parameterized.
- NFR-8 (Testability): Automated tests shall cover all API operations and validation rules.

## 5. Acceptance Criteria
- AC-1: Given the app is running, when the user submits the add form with valid title, ingredients, instructions, and prep time, then the recipe is saved and appears in the list. (FR-1, FR-4, FR-14)
- AC-2: Given the add form, when the user submits with a blank title, ingredients, or instructions, then no recipe is created and a message identifies the invalid field. (FR-2)
- AC-3: Given the add or edit form, when prep time is negative, non-numeric, or fractional, then the submission is rejected with a validation message. (FR-3, FR-9)
- AC-4: Given 3 stored recipes, when the user opens the list, then all 3 are shown with title and prep time. (FR-4)
- AC-5: Given a stored recipe, when the user selects it, then title, ingredients, instructions, and prep time are displayed. (FR-5)
- AC-6: Given recipes "Pancakes" and "Tomato Soup", when the user types "pan" in search, then only "Pancakes" is shown; typing "TOMATO" shows only "Tomato Soup". (FR-6)
- AC-7: Given a recipe with ingredient "basil", when the user searches "basil", then that recipe is shown. (FR-6)
- AC-8: Given an active search, when the user clears the search input, then all recipes are shown. (FR-7)
- AC-9: Given no recipes exist or a search matches nothing, when the list is displayed, then an empty-state message is shown. (FR-8)
- AC-10: Given a stored recipe, when the user edits fields and saves valid values, then the list and detail view show the updated values. (FR-9, FR-14)
- AC-11: Given a recipe ID that does not exist, when view, update, or delete is requested, then a 404 not-found response is returned. (FR-10)
- AC-12: Given a stored recipe, when the user clicks delete and confirms, then the recipe is removed from the list. (FR-11, FR-12, FR-14)
- AC-13: Given a stored recipe, when the user clicks delete and cancels the confirmation, then the recipe remains. (FR-12)
- AC-14: Given recipes were saved, when the application is restarted, then the recipes are still listed. (FR-13)
- AC-15: Given the app is started with `npm start`, when a browser opens http://localhost:3000, then the recipe UI loads. (NFR-1, FR-14)
- AC-16: Given a recipe title containing `<script>alert(1)</script>`, when it is displayed, then it appears as text and no script executes. (NFR-7)

## 6. Conceptual Data Model
**Recipe**
| Field | Type | Notes |
|---|---|---|
| id | integer | Unique, system-generated |
| title | string | Required, non-blank, max 200 chars |
| ingredients | text | Required, non-blank; free text, one ingredient per line |
| instructions | text | Required, non-blank |
| prepTime | integer | Minutes, >= 0, required |
| createdAt | datetime | System-set on creation |
| updatedAt | datetime | System-set on each update |

## 7. Assumptions & Out of Scope
**Assumptions**
- A1: Single user, no login or multi-user separation.
- A2: Prep time is a whole number of minutes and is required (open question resolved).
- A3: Ingredients are stored as one free-text field (newline-separated), not structured items.
- A4: Search matches title and ingredients (the story says "searchable" without specifying fields); search is a case-insensitive substring match.
- A5: Duplicate titles are allowed.
- A6: Default list ordering is newest first (or alphabetical by title; either is acceptable if consistent).
- A7: Search may be performed server-side or client-side; this is left to the architecture stage.
- A8: Deletion is permanent (no undo or trash).

**Out of Scope**
- Authentication, user accounts, sharing
- Images, categories/tags, ratings, favorites
- Import/export, pagination, scaling of servings
- Deployment beyond localhost

## 8. Traceability Table (FR → Acceptance Criteria)
| FR | Acceptance Criteria |
|---|---|
| FR-1 | AC-1 |
| FR-2 | AC-2 |
| FR-3 | AC-3 |
| FR-4 | AC-1, AC-4 |
| FR-5 | AC-5 |
| FR-6 | AC-6, AC-7 |
| FR-7 | AC-8 |
| FR-8 | AC-9 |
| FR-9 | AC-3, AC-10 |
| FR-10 | AC-11 |
| FR-11 | AC-12 |
| FR-12 | AC-12, AC-13 |
| FR-13 | AC-14 |
| FR-14 | AC-1, AC-10, AC-12, AC-15 |
