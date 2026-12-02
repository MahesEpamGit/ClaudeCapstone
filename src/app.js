'use strict';
const path = require('path');
const express = require('express');
const { openDatabase } = require('./db/database');
const { createRepository } = require('./db/recipeRepository');
const { createRecipesRouter } = require('./routes/recipes');

function createApp({ dbPath }) {
  const db = openDatabase(dbPath);
  const repo = createRepository(db);
  const app = express();
  app.locals.db = db;
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Content-Security-Policy', "default-src 'self'");
    next();
  });
  app.use(express.json({ limit: '100kb' }));
  app.use('/api/recipes', createRecipesRouter(repo));
  app.use('/api', (req, res) => {
    res.status(404).json({ error: { code: 'not_found', message: 'Not found' } });
  });
  app.use(express.static(path.join(__dirname, 'public')));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: { code: 'invalid_json', message: 'Malformed JSON body' } });
    }
    if (err && err.type === 'entity.too.large') {
      return res.status(413).json({ error: { code: 'payload_too_large', message: 'Request body too large' } });
    }
    const st = err && (err.status || err.statusCode);
    if (Number.isInteger(st) && st >= 400 && st < 500) {
      return res.status(st).json({ error: { code: 'bad_request', message: 'Bad request' } });
    }
    console.error(err);
    res.status(500).json({ error: { code: 'internal_error', message: 'Internal server error' } });
  });

  return app;
}

module.exports = { createApp };
