'use strict';
const path = require('path');
const { createApp } = require('./app');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';

const app = createApp({ dbPath: path.join(__dirname, '..', 'data', 'database.sqlite') });
app.listen(PORT, HOST, () => {
  console.log(`Recipe manager running at http://localhost:${PORT} (bound to ${HOST})`);
});
