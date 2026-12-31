import { createDatabase } from './db.js';
import { hashPassword } from './security.js';

const email = (process.env.OWNER_EMAIL || process.env.ADMIN_EMAIL || process.argv[2] || '').trim().toLowerCase();
const password = process.env.OWNER_PASSWORD || process.env.ADMIN_PASSWORD || process.argv[3] || '';
const requestedRole = (
  process.env.ROLE ||
  (process.env.OWNER_EMAIL ? 'owner' : '') ||
  process.argv[5] ||
  'admin'
).trim().toLowerCase();
const role = requestedRole === 'owner' ? 'owner' : 'admin';
const name =
  process.env.OWNER_NAME ||
  process.env.ADMIN_NAME ||
  process.argv[4] ||
  (role === 'owner' ? 'Cinema Owner' : 'Cinema Admin');

if (!email || !password || password.length < 8) {
  console.error(
    'Usage: OWNER_EMAIL=owner@cinema.local OWNER_PASSWORD=<min-8-chars> ROLE=owner node server/create-admin.js\n   or: ADMIN_EMAIL=admin@cinema.local ADMIN_PASSWORD=<min-8-chars> ROLE=admin node server/create-admin.js'
  );
  process.exit(1);
}

const db = createDatabase();
const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
const passwordHash = hashPassword(password);

if (existing) {
  db.prepare(
    `UPDATE users SET name = ?, password_hash = ?, role = ?, token_version = token_version + 1 WHERE id = ?`
  ).run(name, passwordHash, role, existing.id);
  console.log(`Updated existing user ${email} to ${role}.`);
} else {
  db.prepare(
    `INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, ?)`
  ).run(email, name, passwordHash, role);
  console.log(`Created ${role} user ${email}.`);
}
