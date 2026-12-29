import crypto from 'node:crypto';
import path from 'node:path';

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

export const config = {
  isProd,
  port: Number(process.env.PORT || 4000),
  currency: (process.env.CINEMA_CURRENCY || 'IQD').toUpperCase(),
  timezone: process.env.CINEMA_TIMEZONE || 'Asia/Baghdad',
  taxRate: Number(process.env.CINEMA_TAX_RATE || 0.15),
  seatLockTtlSeconds: Number(process.env.SEAT_LOCK_TTL_SECONDS || 600),
  dbPath: process.env.DB_PATH || path.join(process.cwd(), 'server', 'data', 'cinema.db'),
  uploadsDir: process.env.UPLOADS_DIR || path.join(process.cwd(), 'server', 'uploads'),
  jwtSecret: getSecret('JWT_SECRET', 'dev-jwt'),
  webhookSecret: getSecret('PAYMENT_WEBHOOK_SECRET', 'dev-webhook'),
  paymentMode: process.env.PAYMENT_PROVIDER_MODE || 'mock',
  stripePublishableKey: process.env.VITE_STRIPE_PUBLISHABLE_KEY || 'pk_test_mock_demo_only',
  allowedOrigins: (
    process.env.ALLOWED_ORIGINS ||
    'http://localhost:5173,http://127.0.0.1:5173,https://abbasalethari-cloud.github.io'
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
};
