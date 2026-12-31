import { config } from './config.js';
import { createDatabase } from './db.js';
import { seedIfEmpty, ensureOwnerAccount } from './seed.js';
import { createApp } from './app.js';

const db = createDatabase();
seedIfEmpty(db, config.basePath);
ensureOwnerAccount(db);

const app = createApp(db);

app.listen(config.port, () => {
  console.log(`Cinema API running on http://localhost:${config.port} (mode: ${config.paymentMode})`);
});
