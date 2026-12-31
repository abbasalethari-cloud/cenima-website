import { config } from './config.js';
import { createDatabase } from './db.js';
import { seedIfEmpty, ensureOwnerAccount } from './seed.js';
import { createApp } from './app.js';

const db = createDatabase();
seedIfEmpty(db, config.basePath);
ensureOwnerAccount(db);

const app = createApp(db);

app.listen(config.port, '0.0.0.0', () => {
  console.log(`Cinema API running on http://0.0.0.0:${config.port} (local & Wi-Fi LAN, mode: ${config.paymentMode})`);
});
