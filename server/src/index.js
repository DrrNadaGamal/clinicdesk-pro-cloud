// Start the sync server: node --no-warnings src/index.js
import { createServer } from 'node:http';
import { openDb } from './db.js';
import { createApp } from './app.js';

const port = Number(process.env.PORT || 8787);
const file = process.env.CDP_DB || './data/clinicdesk.db';
const allowOrigin = process.env.CDP_ORIGIN || '*';
const db = openDb(file);
const app = createApp(db, { allowOrigin });
createServer(app).listen(port, () => {
  console.log(`ClinicDesk sync server on :${port}, db ${file}, origin ${allowOrigin}`);
});
