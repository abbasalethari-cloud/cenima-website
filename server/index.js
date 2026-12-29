import { config } from './config.js';
import { createDatabase } from './db.js';
import { seedIfEmpty } from './seed.js';
import { createApp } from './app.js';

const db = createDatabase();
seedIfEmpty(db, process.env.VITE_BASE_PATH || '/cenima-website');

const app = createApp(db);

app.listen(config.port, () => {
  console.log(`Cinema API running on http://localhost:${config.port} (mode: ${config.paymentMode})`);
});
