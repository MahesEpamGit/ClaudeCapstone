'use strict';
const express = require('express');
const { validateRecipeInput, validateQuery, isValidId } = require('../validation');

function sendError(res, status, code, message, fields) {
  const error = { code, message };
  if (fields) error.fields = fields;
  return res.status(status).json({ error });
}

function createRecipesRouter(repo) {
  const router = express.Router();

  router.get('/', (req, res, next) => {
    try {
      const r = validateQuery(req.query.q);
      if (!r.ok) {
        return sendError(res, 400, 'validation_error', 'Validation failed', { q: r.error });
      }
      res.json(repo.list(r.value));
    } catch (e) { next(e); }
  });

  router.get('/:id', (req, res, next) => {
    try {
      if (!isValidId(req.params.id)) return sendError(res, 400, 'invalid_id', 'Invalid recipe id');
      const rec = repo.get(req.params.id);
      if (!rec) return sendError(res, 404, 'not_found', 'Recipe not found');
      res.json(rec);
    } catch (e) { next(e); }
  });

  router.post('/', (req, res, next) => {
    try {
      const v = validateRecipeInput(req.body);
      if (!v.valid) return sendError(res, 400, 'validation_error', 'Validation failed', v.errors);
      const rec = repo.create(v.value);
      res.status(201).location(`/api/recipes/${rec.id}`).json(rec);
    } catch (e) { next(e); }
  });

  router.put('/:id', (req, res, next) => {
    try {
      if (!isValidId(req.params.id)) return sendError(res, 400, 'invalid_id', 'Invalid recipe id');
      const v = validateRecipeInput(req.body);
      if (!v.valid) return sendError(res, 400, 'validation_error', 'Validation failed', v.errors);
      const rec = repo.update(req.params.id, v.value);
      if (!rec) return sendError(res, 404, 'not_found', 'Recipe not found');
      res.json(rec);
    } catch (e) { next(e); }
  });

  router.delete('/:id', (req, res, next) => {
    try {
      if (!isValidId(req.params.id)) return sendError(res, 400, 'invalid_id', 'Invalid recipe id');
      if (!repo.remove(req.params.id)) return sendError(res, 404, 'not_found', 'Recipe not found');
      res.status(204).end();
    } catch (e) { next(e); }
  });

  return router;
}

module.exports = { createRecipesRouter };
