import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function loadEnvFileIfPresent() {
  const envPath = path.join(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  try {
    if (typeof process.loadEnvFile === 'function') {
      process.loadEnvFile(envPath);
      return;
    }
  } catch {
    // Fall back to lightweight manual parser below
  }
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    if (!key || Object.prototype.hasOwnProperty.call(process.env, key)) continue;
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

loadEnvFileIfPresent();

const isProd = process.env.NODE_ENV === 'production';

function getSecret(name, fallbackLabel) {
  const val = process.env[name];
  if (val && val.length >= 16) return val;
  if (isProd) {
    throw new Error(`Missing or weak required secret environment variable: ${name}`);
  }
  // Ephemeral per-process dev secret (never hardcoded)
  return crypto.createHash('sha256').update(`${fallbackLabel}-${process.pid}-${Date.now()}`).digest('hex');
}

const currency = (process.env.CINEMA_CURRENCY || 'IQD').toUpperCase();
const stripeSecretKey = (process.env.STRIPE_SECRET_KEY || '').trim();
const stripePublishableKey = (
  process.env.STRIPE_PUBLISHABLE_KEY ||
  process.env.VITE_STRIPE_PUBLISHABLE_KEY ||
  ''
).trim();
const stripeWebhookSecret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
const explicitMode = (process.env.PAYMENT_PROVIDER_MODE || '').trim().toLowerCase();
const paymentMode =
  explicitMode === 'stripe' || explicitMode === 'mock'
    ? explicitMode
    : stripeSecretKey.startsWith('sk_')
      ? 'stripe'
      : 'mock';

export const config = {
  isProd,
  port: Number(process.env.PORT || 4000),
  currency,
  timezone: process.env.CINEMA_TIMEZONE || 'Asia/Baghdad',
  taxRate: Number(process.env.CINEMA_TAX_RATE || 0.15),
  seatLockTtlSeconds: Number(process.env.SEAT_LOCK_TTL_SECONDS || 600),
  dbPath: process.env.DB_PATH || path.join(process.cwd(), 'server', 'data', 'cinema.db'),
  uploadsDir: process.env.UPLOADS_DIR || path.join(process.cwd(), 'server', 'uploads'),
  basePath: (process.env.VITE_BASE_PATH || '/cenima-website').replace(/\/$/, ''),
  jwtSecret: getSecret('JWT_SECRET', 'dev-jwt'),
  webhookSecret: getSecret('PAYMENT_WEBHOOK_SECRET', 'dev-webhook'),
  paymentMode,
  stripeSecretKey,
  stripePublishableKey,
  stripeWebhookSecret,
  stripeCurrency: (process.env.STRIPE_CURRENCY || (currency === 'IQD' ? 'usd' : currency)).toLowerCase(),
  iqdToStripeRate: Number(process.env.IQD_TO_STRIPE_RATE || 1310),
  ownerEmail: (process.env.OWNER_EMAIL || '').trim().toLowerCase(),
  ownerPassword: process.env.OWNER_PASSWORD || '',
  ownerName: (process.env.OWNER_NAME || 'Cinema Owner').trim(),
  allowedOrigins: (
    process.env.ALLOWED_ORIGINS ||
    'http://localhost:5173,http://127.0.0.1:5173,https://abbasalethari-cloud.github.io'
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
};
