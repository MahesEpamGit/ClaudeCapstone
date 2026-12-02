'use strict';

const PREP_MSG = 'Prep time must be a whole number of minutes (0 to 100000)';
const MAX_PREP = 100000;
const MAX_TITLE = 200;
const MAX_Q = 200;

function isValidId(id) {
  return typeof id === 'string' && /^[1-9]\d*$/.test(id);
}

function escapeLike(s) {
  return String(s).replace(/[\\%_]/g, (c) => '\\' + c);
}

function parsePrepTime(v) {
  let n;
  if (typeof v === 'number') n = v;
  else if (typeof v === 'string' && /^\d+$/.test(v)) n = Number(v);
  else return null;
  if (!Number.isInteger(n) || n < 0 || n > MAX_PREP) return null;
  return n;
}

function validateRecipeInput(body) {
  const errors = {};
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, errors: { body: 'Request body must be a JSON object' }, value: null };
  }
  const value = {};
  const labels = { title: 'Title', ingredients: 'Ingredients', instructions: 'Instructions' };
  for (const f of ['title', 'ingredients', 'instructions']) {
    const v = body[f];
    if (typeof v !== 'string' || v.trim().length === 0) {
      errors[f] = `${labels[f]} is required`;
    } else {
      value[f] = v.trim();
    }
  }
  if (!errors.title && value.title.length > MAX_TITLE) {
    errors.title = `Title must be at most ${MAX_TITLE} characters`;
  }
  const pt = parsePrepTime(body.prepTime);
  if (pt === null) errors.prepTime = PREP_MSG;
  else value.prepTime = pt;

  const valid = Object.keys(errors).length === 0;
  return { valid, errors, value: valid ? value : null };
}

function validateQuery(q) {
  if (Array.isArray(q)) q = q[0];
  if (q === undefined) return { ok: true, value: '' };
  if (typeof q !== 'string') return { ok: false, error: 'q must be a string' };
  const t = q.trim();
  if (t.length > MAX_Q) return { ok: false, error: `q must be at most ${MAX_Q} characters` };
  return { ok: true, value: t };
}

module.exports = { validateRecipeInput, validateQuery, isValidId, escapeLike };
