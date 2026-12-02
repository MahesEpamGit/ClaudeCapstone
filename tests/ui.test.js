/** @jest-environment jsdom */
const fs = require('fs');
const path = require('path');

const pub = path.join(__dirname, '..', 'src', 'public');
const html = fs.readFileSync(path.join(pub, 'index.html'), 'utf8');
const bodyHtml = html.match(/<body>([\s\S]*)<\/body>/)[1].replace(/<script[^>]*><\/script>/g, '');

const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
const jsonRes = (status, data) => ({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(data) });
const R = (o) => ({ id: 1, title: 'Pancakes', ingredients: 'flour\nmilk', instructions: 'Mix\nFry', prepTime: 15, ...o });

function loadApp(routes) {
  document.body.innerHTML = bodyHtml;
  global.fetch = jest.fn((url, opts) => routes(url, opts || {}));
  window.confirm = jest.fn();
  jest.isolateModules(() => { require('../src/public/app.js'); });
}
const calls = () => fetch.mock.calls.map((c) => [c[1].method, c[0]]);
const type = (v) => { const s = document.getElementById('search'); s.value = v; s.dispatchEvent(new Event('input')); };
const click = (el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true }));

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

describe('list rendering', () => {
  test('AC-4 renders title and prep time for each recipe', async () => {
    loadApp(() => Promise.resolve(jsonRes(200, [R(), R({ id: 2, title: 'Soup', prepTime: 5 })])));
    await flush();
    const cards = document.querySelectorAll('#recipe-list li');
    expect(cards).toHaveLength(2);
    expect(cards[0].textContent).toContain('Pancakes');
    expect(cards[0].textContent).toContain('15 min');
    expect(document.getElementById('empty').hidden).toBe(true);
  });

  test('AC-9 empty state text, no search', async () => {
    loadApp(() => Promise.resolve(jsonRes(200, [])));
    await flush();
    const e = document.getElementById('empty');
    expect(e.hidden).toBe(false);
    expect(e.textContent).toBe('No recipes yet. Add your first one.');
  });

  test('AC-9 empty state text, search with no match', async () => {
    loadApp(() => Promise.resolve(jsonRes(200, [])));
    await flush();
    type('zzz');
    jest.advanceTimersByTime(250);
    await flush();
    expect(document.getElementById('empty').textContent).toBe('No recipes match your search.');
  });

  test('list load failure shows #list-error', async () => {
    loadApp(() => Promise.resolve(jsonRes(500, { error: { message: 'boom' } })));
    await flush();
    const e = document.getElementById('list-error');
    expect(e.hidden).toBe(false);
    expect(e.textContent).toBe('boom');
  });
});

describe('search (AC-6, AC-8)', () => {
  test('debounce 250 ms and encodes q', async () => {
    loadApp(() => Promise.resolve(jsonRes(200, [])));
    await flush();
    fetch.mockClear();
    type('a b&');
    jest.advanceTimersByTime(249);
    expect(fetch).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(calls()).toEqual([['GET', '/api/recipes?q=a%20b%26']]);
  });

  test('AC-8 clearing search fetches without q and shows full list', async () => {
    const all = [R(), R({ id: 2, title: 'Soup' })];
    loadApp((url) => Promise.resolve(jsonRes(200, url.includes('q=') ? [all[0]] : all)));
    await flush();
    type('pan'); jest.advanceTimersByTime(250); await flush();
    expect(document.querySelectorAll('#recipe-list li')).toHaveLength(1);
    type(''); jest.advanceTimersByTime(250); await flush();
    expect(fetch.mock.calls[fetch.mock.calls.length - 1][0]).toBe('/api/recipes');
    expect(document.querySelectorAll('#recipe-list li')).toHaveLength(2);
  });

  test('stale response is not rendered', async () => {
    let resolveSlow;
    loadApp((url) => {
      if (url.includes('q=slow')) return new Promise((r) => { resolveSlow = () => r(jsonRes(200, [R({ title: 'STALE' })])); });
      return Promise.resolve(jsonRes(200, [R({ title: 'FRESH' })]));
    });
    await flush();
    type('slow'); jest.advanceTimersByTime(250);
    type(''); jest.advanceTimersByTime(250); await flush();
    resolveSlow(); await flush();
    expect(document.getElementById('recipe-list').textContent).toContain('FRESH');
    expect(document.getElementById('recipe-list').textContent).not.toContain('STALE');
  });
});

describe('delete (AC-12, AC-13)', () => {
  const routes = (url, o) => Promise.resolve(o.method === 'DELETE' ? jsonRes(204) : jsonRes(200, [R()]));
  const delBtn = () => document.querySelector('#recipe-list button.danger');

  test('AC-12 confirm true sends DELETE and refreshes list', async () => {
    loadApp(routes);
    await flush();
    window.confirm.mockReturnValue(true);
    fetch.mockClear();
    click(delBtn()); await flush();
    expect(window.confirm).toHaveBeenCalledWith('Delete this recipe?');
    expect(calls()).toEqual([['DELETE', '/api/recipes/1'], ['GET', '/api/recipes']]);
  });

  test('AC-13 confirm false sends no DELETE', async () => {
    loadApp(routes);
    await flush();
    window.confirm.mockReturnValue(false);
    fetch.mockClear();
    click(delBtn()); await flush();
    expect(fetch).not.toHaveBeenCalled();
    expect(document.querySelectorAll('#recipe-list li')).toHaveLength(1);
  });
});

describe('detail view (AC-5, FR-5)', () => {
  test('View shows ingredients, instructions and prep time as text', async () => {
    loadApp((url) => Promise.resolve(url === '/api/recipes/1' ? jsonRes(200, R()) : jsonRes(200, [R()])));
    await flush();
    click(document.querySelector('#recipe-list button'));
    await flush();
    expect(document.getElementById('detail-view').hidden).toBe(false);
    expect(document.getElementById('list-view').hidden).toBe(true);
    expect(document.getElementById('detail-title').textContent).toBe('Pancakes');
    expect(document.getElementById('detail-ingredients').textContent).toBe('flour\nmilk');
    expect(document.getElementById('detail-instructions').textContent).toBe('Mix\nFry');
    expect(document.getElementById('detail-time').textContent).toContain('15');
    click(document.getElementById('detail-back'));
    expect(document.getElementById('list-view').hidden).toBe(false);
  });
});

describe('form (AC-1, AC-2, AC-3, AC-10)', () => {
  const fill = (o = {}) => {
    const v = { title: 'Soup', ingredients: 'water', instructions: 'boil', prepTime: '5', ...o };
    document.getElementById('f-title').value = v.title;
    document.getElementById('f-ingredients').value = v.ingredients;
    document.getElementById('f-instructions').value = v.instructions;
    document.getElementById('f-prepTime').value = v.prepTime;
  };
  const submit = () => document.getElementById('recipe-form').dispatchEvent(new Event('submit', { cancelable: true }));

  test('Add opens form; Cancel returns to list', async () => {
    loadApp(() => Promise.resolve(jsonRes(200, [])));
    await flush();
    click(document.getElementById('add-btn'));
    expect(document.getElementById('form-view').hidden).toBe(false);
    click(document.getElementById('cancel-btn'));
    expect(document.getElementById('list-view').hidden).toBe(false);
  });

  test('AC-2 client-side validation blocks submit and shows inline errors', async () => {
    loadApp(() => Promise.resolve(jsonRes(200, [])));
    await flush();
    click(document.getElementById('add-btn'));
    fill({ title: '  ' });
    fetch.mockClear();
    submit(); await flush();
    expect(fetch).not.toHaveBeenCalled();
    expect(document.getElementById('err-title').textContent).toBe('Title is required');
  });

  test.each(['-1', '1.5', 'abc', ''])('AC-3 client rejects prepTime %p', async (p) => {
    loadApp(() => Promise.resolve(jsonRes(200, [])));
    await flush();
    click(document.getElementById('add-btn'));
    fill({ prepTime: p });
    fetch.mockClear();
    submit(); await flush();
    expect(fetch).not.toHaveBeenCalled();
    expect(document.getElementById('err-prepTime').textContent).toMatch(/whole number/);
  });

  test('AC-1 valid submit POSTs payload and returns to refreshed list', async () => {
    loadApp((url, o) => Promise.resolve(o.method === 'POST' ? jsonRes(201, R()) : jsonRes(200, [])));
    await flush();
    click(document.getElementById('add-btn'));
    fill();
    fetch.mockClear();
    submit(); await flush();
    expect(calls()).toEqual([['POST', '/api/recipes'], ['GET', '/api/recipes']]);
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ title: 'Soup', ingredients: 'water', instructions: 'boil', prepTime: 5 });
    expect(document.getElementById('list-view').hidden).toBe(false);
  });

  test('AC-10 Edit prefills and PUTs', async () => {
    loadApp((url, o) => Promise.resolve(o.method === 'PUT' ? jsonRes(200, R()) : jsonRes(200, [R()])));
    await flush();
    click(document.querySelector('#recipe-list button.secondary'));
    expect(document.getElementById('f-title').value).toBe('Pancakes');
    expect(document.getElementById('f-prepTime').value).toBe('15');
    document.getElementById('f-title').value = 'Waffles';
    fetch.mockClear();
    submit(); await flush();
    expect(calls()[0]).toEqual(['PUT', '/api/recipes/1']);
    expect(JSON.parse(fetch.mock.calls[0][1].body).title).toBe('Waffles');
  });

  test('FR-2 server 400 fields shown inline', async () => {
    loadApp((url, o) => Promise.resolve(o.method === 'POST'
      ? jsonRes(400, { error: { code: 'validation_error', fields: { title: 'Title is required' } } })
      : jsonRes(200, [])));
    await flush();
    click(document.getElementById('add-btn'));
    fill();
    submit(); await flush();
    expect(document.getElementById('err-title').textContent).toBe('Title is required');
    expect(document.getElementById('form-view').hidden).toBe(false);
  });

  test('server error without fields shown in #err-form', async () => {
    loadApp((url, o) => Promise.resolve(o.method === 'POST' ? jsonRes(500, { error: { message: 'Oops' } }) : jsonRes(200, [])));
    await flush();
    click(document.getElementById('add-btn'));
    fill();
    submit(); await flush();
    expect(document.getElementById('err-form').textContent).toBe('Oops');
  });
});

describe('security and accessibility (AC-16, NFR-3, NFR-7)', () => {
  test('AC-16 script in title rendered as text, not executed', async () => {
    const t = '<script>alert(1)</script>';
    loadApp(() => Promise.resolve(jsonRes(200, [R({ title: t })])));
    await flush();
    expect(document.querySelector('#recipe-list h2').textContent).toBe(t);
    expect(document.querySelectorAll('#recipe-list script')).toHaveLength(0);
  });

  test('AC-16 app.js has no innerHTML', () => {
    expect(fs.readFileSync(path.join(pub, 'app.js'), 'utf8')).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
  });

  test('CSP: index.html has no inline script, style element or style attribute', () => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script').forEach((s) => { expect(s.getAttribute('src')).toBeTruthy(); expect(s.textContent.trim()).toBe(''); });
    expect(doc.querySelectorAll('style')).toHaveLength(0);
    expect(doc.querySelectorAll('[style]')).toHaveLength(0);
  });

  test('NFR-3 every input/textarea has an associated label', () => {
    document.body.innerHTML = bodyHtml;
    const fields = document.querySelectorAll('input, textarea');
    expect(fields.length).toBeGreaterThanOrEqual(5);
    fields.forEach((f) => expect(document.querySelector(`label[for="${f.id}"]`)).not.toBeNull());
  });
});
