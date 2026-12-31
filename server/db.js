import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';

export function createDatabase(dbPath = config.dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('user', 'admin', 'owner')) DEFAULT 'user',
      token_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS branches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name_en TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      city TEXT NOT NULL,
      timezone TEXT NOT NULL DEFAULT 'Asia/Riyadh'
    );

    CREATE TABLE IF NOT EXISTS halls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
      name_en TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      tier TEXT NOT NULL CHECK(tier IN ('platinum', 'gold', 'silver')),
      rows_json TEXT NOT NULL,
      seats_per_row INTEGER NOT NULL DEFAULT 10,
      vip_rows_json TEXT NOT NULL,
      cleaning_minutes INTEGER NOT NULL DEFAULT 20,
      vip_surcharge_cents INTEGER NOT NULL DEFAULT 1500,
      features_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS movies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      title_en TEXT NOT NULL,
      title_ar TEXT NOT NULL,
      description_en TEXT NOT NULL,
      description_ar TEXT NOT NULL,
      poster_url TEXT NOT NULL,
      cover_url TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL CHECK(duration_minutes > 0),
      language TEXT NOT NULL,
      subtitle_language TEXT NOT NULL,
      genres_json TEXT NOT NULL,
      age_rating TEXT NOT NULL,
      cast_note TEXT NOT NULL DEFAULT '',
      default_price_cents INTEGER NOT NULL DEFAULT 1500000,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS weekly_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      week_start_date TEXT NOT NULL,
      week_end_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('draft', 'published', 'archived')) DEFAULT 'draft',
      updated_by INTEGER REFERENCES users(id),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS showtimes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schedule_id INTEGER NOT NULL REFERENCES weekly_schedules(id) ON DELETE CASCADE,
      movie_id INTEGER NOT NULL REFERENCES movies(id),
      branch_id INTEGER NOT NULL REFERENCES branches(id),
      hall_id INTEGER NOT NULL REFERENCES halls(id),
      show_date TEXT NOT NULL,
      start_time_utc TEXT NOT NULL,
      end_time_utc TEXT NOT NULL,
      display_time_local TEXT NOT NULL,
      format TEXT NOT NULL CHECK(format IN ('2D', '3D', 'IMAX')) DEFAULT '2D',
      language TEXT NOT NULL,
      subtitle_language TEXT NOT NULL,
      base_price_cents INTEGER NOT NULL CHECK(base_price_cents >= 0),
      currency TEXT NOT NULL DEFAULT 'SAR',
      status TEXT NOT NULL CHECK(status IN ('active', 'cancelled')) DEFAULT 'active',
      cancellation_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS promo_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE COLLATE NOCASE,
      benefit_type TEXT NOT NULL CHECK(benefit_type IN ('fixed_price', 'fixed_discount', 'percent_discount')),
      value_int INTEGER NOT NULL CHECK(value_int > 0),
      currency TEXT NOT NULL DEFAULT 'SAR',
      starts_at_utc TEXT NOT NULL,
      ends_at_utc TEXT NOT NULL,
      max_total_uses INTEGER NOT NULL DEFAULT 100,
      max_uses_per_user INTEGER NOT NULL DEFAULT 1,
      current_uses INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      min_tickets INTEGER NOT NULL DEFAULT 1,
      min_order_cents INTEGER NOT NULL DEFAULT 0,
      applicable_showtime_ids_json TEXT,
      applicable_days_json TEXT,
      eligible_card_brands_json TEXT,
      eligible_issuer_banks_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_ref TEXT NOT NULL UNIQUE,
      access_token_hash TEXT NOT NULL,
      user_id INTEGER REFERENCES users(id),
      showtime_id INTEGER NOT NULL REFERENCES showtimes(id),
      status TEXT NOT NULL CHECK(status IN ('pending', 'confirmed', 'cancelled', 'expired', 'refunded')) DEFAULT 'pending',
      payment_status TEXT NOT NULL CHECK(payment_status IN ('pending', 'paid', 'failed', 'refunded')) DEFAULT 'pending',
      ticket_count INTEGER NOT NULL CHECK(ticket_count > 0),
      subtotal_cents INTEGER NOT NULL,
      discount_cents INTEGER NOT NULL DEFAULT 0,
      tax_cents INTEGER NOT NULL DEFAULT 0,
      total_cents INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'SAR',
      promo_code_id INTEGER REFERENCES promo_codes(id),
      idempotency_key TEXT NOT NULL UNIQUE,
      barcode_code TEXT,
      ticket_status TEXT NOT NULL CHECK(ticket_status IN ('valid', 'used')) DEFAULT 'valid',
      used_at TEXT,
      used_by INTEGER REFERENCES users(id),
      expires_at_utc TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS booking_seats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      showtime_id INTEGER NOT NULL REFERENCES showtimes(id),
      seat_id TEXT NOT NULL,
      is_vip INTEGER NOT NULL DEFAULT 0,
      price_cents INTEGER NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('locked', 'confirmed', 'released')) DEFAULT 'locked'
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_seat
      ON booking_seats(showtime_id, seat_id)
      WHERE status IN ('locked', 'confirmed');

    CREATE TABLE IF NOT EXISTS payment_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      provider TEXT NOT NULL,
      provider_intent_id TEXT NOT NULL UNIQUE,
      idempotency_key TEXT NOT NULL UNIQUE,
      amount_cents INTEGER NOT NULL,
      currency TEXT NOT NULL,
      card_brand TEXT,
      issuer_bank TEXT,
      last4 TEXT,
      status TEXT NOT NULL CHECK(status IN ('created', 'requires_action', 'succeeded', 'failed')) DEFAULT 'created',
      failure_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS webhook_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id TEXT NOT NULL UNIQUE,
      event_type TEXT NOT NULL,
      processed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER REFERENCES users(id),
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  runMigrations(db);

  return db;
}

function runMigrations(db) {
  // Migrate users table from legacy ('customer', 'admin') role constraint to ('user', 'admin', 'owner')
  const usersSqlRow = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'`)
    .get();
  if (usersSqlRow?.sql && (usersSqlRow.sql.includes("'customer'") || !usersSqlRow.sql.includes("'owner'"))) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.exec(`
        CREATE TABLE users_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          email TEXT NOT NULL UNIQUE COLLATE NOCASE,
          name TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('user', 'admin', 'owner')) DEFAULT 'user',
          token_version INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO users_new (id, email, name, password_hash, role, token_version, created_at)
        SELECT id, email, name, password_hash,
               CASE WHEN role = 'customer' THEN 'user' ELSE role END,
               token_version, created_at
        FROM users;
        DROP TABLE users;
        ALTER TABLE users_new RENAME TO users;
      `);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  // Ensure movies.default_price_cents exists on older databases
  const movieCols = db.prepare(`PRAGMA table_info(movies)`).all();
  if (!movieCols.some((c) => c.name === 'default_price_cents')) {
    const defaultPrice = config.currency === 'IQD' ? 1500000 : 1500;
    db.exec(`ALTER TABLE movies ADD COLUMN default_price_cents INTEGER NOT NULL DEFAULT ${defaultPrice};`);
  }

  // Ensure bookings barcode/ticket columns exist on older databases
  const bookingCols = db.prepare(`PRAGMA table_info(bookings)`).all();
  if (!bookingCols.some((c) => c.name === 'barcode_code')) {
    db.exec(`ALTER TABLE bookings ADD COLUMN barcode_code TEXT;`);
    db.exec(`UPDATE bookings SET barcode_code = 'TKT-' || REPLACE(booking_ref, 'BK-', '') WHERE barcode_code IS NULL;`);
  }
  if (!bookingCols.some((c) => c.name === 'ticket_status')) {
    db.exec(`ALTER TABLE bookings ADD COLUMN ticket_status TEXT NOT NULL DEFAULT 'valid';`);
  }
  if (!bookingCols.some((c) => c.name === 'used_at')) {
    db.exec(`ALTER TABLE bookings ADD COLUMN used_at TEXT;`);
  }
  if (!bookingCols.some((c) => c.name === 'used_by')) {
    db.exec(`ALTER TABLE bookings ADD COLUMN used_by INTEGER REFERENCES users(id);`);
  }
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_barcode ON bookings(barcode_code) WHERE barcode_code IS NOT NULL;`);
}

export function releaseExpiredBookings(db) {
  const nowIso = new Date().toISOString();
  const expired = db
    .prepare(
      `SELECT id FROM bookings WHERE status = 'pending' AND expires_at_utc < ?`
    )
    .all(nowIso);

  if (expired.length === 0) return 0;

  db.exec('BEGIN IMMEDIATE');
  try {
    const updateBooking = db.prepare(
      `UPDATE bookings SET status = 'expired', payment_status = 'failed' WHERE id = ? AND status = 'pending'`
    );
    const releaseSeats = db.prepare(
      `UPDATE booking_seats SET status = 'released' WHERE booking_id = ? AND status = 'locked'`
    );
    for (const row of expired) {
      updateBooking.run(row.id);
      releaseSeats.run(row.id);
    }
    db.exec('COMMIT');
    return expired.length;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
