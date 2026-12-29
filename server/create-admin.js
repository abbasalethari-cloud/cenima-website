import { createDatabase } from './db.js';
import { hashPassword } from './security.js';

const email = (process.env.ADMIN_EMAIL || process.argv[2] || '').trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD || process.argv[3] || '';
const name = process.env.ADMIN_NAME || process.argv[4] || 'Cinema Admin';

if (!email || !password || password.length < 10) {
  console.error(
    'Usage: ADMIN_EMAIL=admin@cinema.local ADMIN_PASSWORD=<min-10-chars> node server/create-admin.js'
  );
  process.exit(1);
}

const db = createDatabase();
const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
const passwordHash = hashPassword(password);

if (existing) {
  db.prepare(
    `UPDATE users SET password_hash = ?, role = 'admin', token_version = token_version + 1 WHERE id = ?`
  ).run(passwordHash, existing.id);
  console.log(`Updated existing user ${email} to admin.`);
} else {
  db.prepare(
    `INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, 'admin')`
  ).run(email, name, passwordHash);
  console.log(`Created admin user ${email}.`);
}
