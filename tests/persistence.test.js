const fs = require('fs');
const os = require('os');
const path = require('path');
const { openDatabase } = require('../src/db/database');
const { createRepository } = require('../src/db/recipeRepository');

let dir;
beforeAll(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'recipes-')); });
afterAll(() => { fs.rmSync(dir, { recursive: true, force: true }); });

describe('persistence (AC-14, FR-13, NFR-4)', () => {
  test('AC-14 data survives close and reopen; parent dir auto-created', () => {
    const file = path.join(dir, 'nested', 'deeper', 'db.sqlite');
    let db = openDatabase(file);
    const created = createRepository(db).create({ title: 'Soup', ingredients: 'water', instructions: 'boil', prepTime: 5 });
    db.close();
    expect(fs.existsSync(file)).toBe(true);

    db = openDatabase(file);
    const repo = createRepository(db);
    expect(repo.list('')).toHaveLength(1);
    expect(repo.get(created.id)).toMatchObject({ title: 'Soup', prepTime: 5 });
    db.close();
  });
  test('reopen does not wipe existing schema/data (IF NOT EXISTS)', () => {
    const file = path.join(dir, 'again.sqlite');
    for (let i = 0; i < 3; i++) {
      const db = openDatabase(file);
      createRepository(db).create({ title: 'R' + i, ingredients: 'a', instructions: 'b', prepTime: 1 });
      db.close();
    }
    const db = openDatabase(file);
    expect(createRepository(db).list('')).toHaveLength(3);
    db.close();
  });
  test('DB CHECK constraints reject bad rows (NFR-4)', () => {
    const db = openDatabase(':memory:');
    expect(() => db.prepare("INSERT INTO recipes (title,ingredients,instructions,prep_time) VALUES (' ','a','b',1)").run()).toThrow();
    expect(() => db.prepare("INSERT INTO recipes (title,ingredients,instructions,prep_time) VALUES ('t','a','b',-1)").run()).toThrow();
    db.close();
  });
  test('repository update/remove return null/false for missing id', () => {
    const db = openDatabase(':memory:');
    const repo = createRepository(db);
    expect(repo.update(5, { title: 't', ingredients: 'a', instructions: 'b', prepTime: 1 })).toBeNull();
    expect(repo.remove(5)).toBe(false);
    db.close();
  });
});
