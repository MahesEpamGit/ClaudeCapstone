const { openDatabase } = require('../src/db/database');
const { createRepository } = require('../src/db/recipeRepository');

const run = process.env.RUN_PERF ? describe : describe.skip;

run('NFR-2 performance smoke (1000 rows)', () => {
  let db, repo;
  beforeAll(() => {
    db = openDatabase(':memory:');
    repo = createRepository(db);
    for (let i = 0; i < 1000; i++) {
      repo.create({ title: 'Recipe ' + i, ingredients: 'item' + i + ', salt', instructions: 'cook ' + i, prepTime: i % 120 });
    }
  });
  afterAll(() => db.close());
  test('NFR-2 list under 500 ms', () => {
    const t = Date.now();
    expect(repo.list('')).toHaveLength(1000);
    expect(Date.now() - t).toBeLessThan(500);
  });
  test('NFR-2 search under 500 ms', () => {
    const t = Date.now();
    expect(repo.list('item99').length).toBeGreaterThan(0);
    expect(Date.now() - t).toBeLessThan(500);
  });
});
