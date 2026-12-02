const { validateRecipeInput, validateQuery, isValidId, escapeLike } = require('../src/validation');

const base = { title: 'T', ingredients: 'i', instructions: 's', prepTime: 10 };
const withPrep = (p) => validateRecipeInput({ ...base, prepTime: p });

describe('validateRecipeInput prepTime (AC-3, FR-3)', () => {
  test.each([[0], [100000], ['12'], ['0']])('accepts %p', (p) => {
    expect(withPrep(p).valid).toBe(true);
  });
  test.each([[100001], ['1.5'], ['-1'], [''], [null], [true], [NaN], [1.5], [-1], [undefined], ['abc'], [Infinity]])(
    'rejects %p', (p) => {
      const r = withPrep(p);
      expect(r.valid).toBe(false);
      expect(r.errors.prepTime).toMatch(/whole number of minutes/);
    });
  test('returns numeric prepTime for digit string', () => {
    expect(withPrep('12').value.prepTime).toBe(12);
  });
});

describe('validateRecipeInput text fields (AC-2, FR-1, FR-2)', () => {
  test.each(['title', 'ingredients', 'instructions'])('blank %s rejected', (f) => {
    expect(validateRecipeInput({ ...base, [f]: '   ' }).errors[f]).toBeDefined();
    expect(validateRecipeInput({ ...base, [f]: undefined }).errors[f]).toBeDefined();
    expect(validateRecipeInput({ ...base, [f]: 5 }).errors[f]).toBeDefined();
  });
  test('title 200 ok, 201 rejected', () => {
    expect(validateRecipeInput({ ...base, title: 'a'.repeat(200) }).valid).toBe(true);
    expect(validateRecipeInput({ ...base, title: 'a'.repeat(201) }).errors.title).toMatch(/200/);
  });
  test('collects multiple errors', () => {
    const r = validateRecipeInput({ title: '', ingredients: '', instructions: '', prepTime: -1 });
    expect(Object.keys(r.errors).sort()).toEqual(['ingredients', 'instructions', 'prepTime', 'title']);
    expect(r.value).toBeNull();
  });
  test('trims values', () => {
    const r = validateRecipeInput({ title: '  A  ', ingredients: ' b ', instructions: ' c ', prepTime: 1 });
    expect(r.value).toEqual({ title: 'A', ingredients: 'b', instructions: 'c', prepTime: 1 });
  });
  test.each([[null], [[]], ['x'], [5], [undefined]])('non-object body %p invalid', (b) => {
    const r = validateRecipeInput(b);
    expect(r.valid).toBe(false);
    expect(r.errors.body).toBeDefined();
  });
});

describe('validateQuery', () => {
  test('missing -> empty', () => expect(validateQuery(undefined)).toEqual({ ok: true, value: '' }));
  test('array uses first', () => expect(validateQuery(['a', 'b']).value).toBe('a'));
  test('object rejected', () => expect(validateQuery({ x: 1 })).toEqual({ ok: false, error: 'q must be a string' }));
  test('trims', () => expect(validateQuery('  pan ').value).toBe('pan'));
  test('empty after trim', () => expect(validateQuery('   ').value).toBe(''));
  test('200 ok, 201 rejected', () => {
    expect(validateQuery('a'.repeat(200)).ok).toBe(true);
    expect(validateQuery('a'.repeat(201)).error).toBe('q must be at most 200 characters');
  });
});

describe('isValidId / escapeLike', () => {
  test.each([['1', true], ['42', true], ['0', false], ['01', false], ['-1', false], ['1.5', false], ['abc', false], ['', false], [1, false]])(
    'isValidId(%p)=%p', (v, e) => expect(isValidId(v)).toBe(e));
  test('escapeLike escapes %, _ and backslash', () => {
    expect(escapeLike('50%_a\\b')).toBe('50\\%\\_a\\\\b');
    expect(escapeLike('plain')).toBe('plain');
  });
});
