const request = require('supertest');
const { createApp } = require('../src/app');

let app;
beforeEach(() => { app = createApp({ dbPath: ':memory:' }); });
afterEach(() => { app.locals.db.close(); });

const rec = (o = {}) => ({ title: 'Pancakes', ingredients: 'flour, milk, basil', instructions: 'Mix and fry', prepTime: 15, ...o });
const make = async (o) => (await request(app).post('/api/recipes').send(rec(o))).body;

describe('POST /api/recipes (AC-1, AC-2, AC-3)', () => {
  test('AC-1 creates 201 with Location', async () => {
    const res = await request(app).post('/api/recipes').send(rec());
    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/api/recipes/${res.body.id}`);
    expect(res.body).toMatchObject({ title: 'Pancakes', prepTime: 15 });
    expect(res.body.createdAt).toBeDefined();
    expect(res.body.updatedAt).toBeDefined();
  });
  test('AC-2 blank fields give 400 with fields', async () => {
    const res = await request(app).post('/api/recipes').send(rec({ title: ' ', ingredients: '', instructions: '' }));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(Object.keys(res.body.error.fields).sort()).toEqual(['ingredients', 'instructions', 'title']);
    expect((await request(app).get('/api/recipes')).body).toEqual([]);
  });
  test.each([[-1], ['1.5'], ['abc'], [1.5]])('AC-3 prepTime %p rejected', async (p) => {
    const res = await request(app).post('/api/recipes').send(rec({ prepTime: p }));
    expect(res.status).toBe(400);
    expect(res.body.error.fields.prepTime).toBeDefined();
  });
  test('non-object JSON body gives 400 fields.body', async () => {
    const res = await request(app).post('/api/recipes').set('Content-Type', 'application/json').send('[1]');
    expect(res.status).toBe(400);
    expect(res.body.error.fields.body).toBeDefined();
  });
  test('malformed JSON gives 400 invalid_json', async () => {
    const res = await request(app).post('/api/recipes').set('Content-Type', 'application/json').send('{bad');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_json');
  });
  test('body over 100kb gives 413', async () => {
    const res = await request(app).post('/api/recipes').send(rec({ instructions: 'x'.repeat(120 * 1024) }));
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('payload_too_large');
  });
  test('R-1 unsupported content-encoding gives 4xx JSON, not 500', async () => {
    const res = await request(app).post('/api/recipes')
      .set('Content-Type', 'application/json').set('Content-Encoding', 'br').send('{}');
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('bad_request');
  });
});

describe('GET /api/recipes (AC-4, AC-6, AC-7, AC-8, AC-9)', () => {
  test('AC-4 lists all newest first', async () => {
    await make({ title: 'A' }); await make({ title: 'B' }); await make({ title: 'C' });
    const res = await request(app).get('/api/recipes');
    expect(res.status).toBe(200);
    expect(res.body.map((r) => r.title)).toEqual(['C', 'B', 'A']);
    expect(res.body[0].prepTime).toBe(15);
  });
  test('AC-9 empty list returns []', async () => {
    expect((await request(app).get('/api/recipes')).body).toEqual([]);
  });
  describe('search', () => {
    beforeEach(async () => {
      await make({ title: 'Pancakes', ingredients: 'flour, basil' });
      await make({ title: 'Tomato Soup', ingredients: 'tomato, water' });
    });
    const titles = async (qs) => (await request(app).get('/api/recipes' + qs)).body.map((r) => r.title);
    test('AC-6 by title, case-insensitive', async () => {
      expect(await titles('?q=pan')).toEqual(['Pancakes']);
      expect(await titles('?q=TOMATO')).toEqual(['Tomato Soup']);
    });
    test('AC-7 by ingredient', async () => expect(await titles('?q=basil')).toEqual(['Pancakes']));
    test('AC-8 empty q returns all', async () => {
      expect(await titles('?q=')).toHaveLength(2);
      expect(await titles('?q=%20%20')).toHaveLength(2);
    });
    test('AC-9 no match returns []', async () => expect(await titles('?q=zzz')).toEqual([]));
    test('% and _ are literal', async () => {
      await make({ title: '100% Juice' });
      expect(await titles('?q=%25')).toEqual(['100% Juice']);
      expect(await titles('?q=_')).toEqual([]);
    });
    test('SQL injection attempt is inert', async () => {
      expect(await titles("?q=' OR 1=1 --")).toEqual([]);
    });
    test('array q uses first', async () => expect(await titles('?q=pan&q=tomato')).toEqual(['Pancakes']));
    test('object q gives 400', async () => {
      const res = await request(app).get('/api/recipes?q[x]=1');
      expect(res.status).toBe(400);
      expect(res.body.error.fields.q).toBeDefined();
    });
    test('201-char q gives 400, 200-char gives 200', async () => {
      expect((await request(app).get('/api/recipes?q=' + 'a'.repeat(201))).status).toBe(400);
      expect((await request(app).get('/api/recipes?q=' + 'a'.repeat(200))).status).toBe(200);
    });
  });
});

describe('GET /api/recipes/:id (AC-5, AC-11)', () => {
  test('AC-5 returns full recipe', async () => {
    const c = await make();
    const res = await request(app).get(`/api/recipes/${c.id}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: c.id, title: 'Pancakes', ingredients: 'flour, milk, basil', instructions: 'Mix and fry', prepTime: 15 });
  });
  test('AC-11 unknown id 404', async () => {
    const res = await request(app).get('/api/recipes/999');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });
  test('huge id 404', async () => {
    expect((await request(app).get('/api/recipes/99999999999999999999999')).status).toBe(404);
  });
  test.each(['abc', '0', '-1', '1.5', '01'])('invalid id %s gives 400', async (id) => {
    const res = await request(app).get(`/api/recipes/${id}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_id');
  });
});

describe('PUT /api/recipes/:id (AC-10, AC-11, AC-3)', () => {
  test('AC-10 updates and persists', async () => {
    const c = await make();
    const res = await request(app).put(`/api/recipes/${c.id}`).send(rec({ title: 'Waffles', prepTime: 20 }));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: c.id, title: 'Waffles', prepTime: 20 });
    expect((await request(app).get(`/api/recipes/${c.id}`)).body.title).toBe('Waffles');
    expect((await request(app).get('/api/recipes')).body[0].title).toBe('Waffles');
  });
  test('AC-11 unknown id 404', async () => {
    const res = await request(app).put('/api/recipes/999').send(rec());
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });
  test('AC-3 invalid prepTime 400, record unchanged', async () => {
    const c = await make();
    const res = await request(app).put(`/api/recipes/${c.id}`).send(rec({ prepTime: -5 }));
    expect(res.status).toBe(400);
    expect((await request(app).get(`/api/recipes/${c.id}`)).body.prepTime).toBe(15);
  });
  test('check order: bad id before body', async () => {
    const res = await request(app).put('/api/recipes/abc').send({});
    expect(res.body.error.code).toBe('invalid_id');
  });
  test('check order: body before existence', async () => {
    const res = await request(app).put('/api/recipes/999').send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
  });
});

describe('DELETE /api/recipes/:id (AC-11, AC-12)', () => {
  test('AC-12 deletes then 404', async () => {
    const c = await make();
    expect((await request(app).delete(`/api/recipes/${c.id}`)).status).toBe(204);
    expect((await request(app).get(`/api/recipes/${c.id}`)).status).toBe(404);
    expect((await request(app).get('/api/recipes')).body).toEqual([]);
  });
  test('AC-11 unknown id 404', async () => {
    expect((await request(app).delete('/api/recipes/999')).status).toBe(404);
  });
  test('invalid id 400', async () => {
    expect((await request(app).delete('/api/recipes/abc')).body.error.code).toBe('invalid_id');
  });
});

describe('static and misc (AC-15)', () => {
  test('AC-15 GET / serves UI', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.text).toContain('id="search"');
    expect(res.text).toContain('id="recipe-form"');
  });
  test('static app.js and styles.css served', async () => {
    expect((await request(app).get('/app.js')).status).toBe(200);
    expect((await request(app).get('/styles.css')).status).toBe(200);
  });
  test('unknown /api path gives JSON 404', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/json/);
    expect(res.body.error.code).toBe('not_found');
  });
  test('security headers present (NFR-7)', async () => {
    const res = await request(app).get('/');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBe("default-src 'self'");
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
  test('unexpected error gives generic 500 without stack', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    app.locals.db.close();
    const res = await request(app).get('/api/recipes');
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('internal_error');
    expect(JSON.stringify(res.body)).not.toMatch(/at |stack/);
    spy.mockRestore();
    app = createApp({ dbPath: ':memory:' }); // so afterEach can close
  });
});
