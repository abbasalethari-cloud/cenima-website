import express from 'express';
import { z } from 'zod';
import {
  hashPassword,
  verifyPassword,
  signSessionToken,
  setAuthCookies,
  clearAuthCookies,
  authLimiter,
  promoLimiter,
} from '../security.js';
import { releaseExpiredBookings } from '../db.js';
import { config } from '../config.js';
import { calculateServerPricing } from '../services/pricing.js';

export function createPublicRouter(db, auth) {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  const registerSchema = z.object({
    email: z.string().email().max(120),
    name: z.string().trim().min(2).max(80),
    password: z.string().min(8).max(128),
  });

  router.post('/auth/register', authLimiter, (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid registration fields', details: parsed.error.flatten() });
    }
    const email = parsed.data.email.trim().toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return res.status(409).json({ error: 'Email already registered' });
    }
    const passwordHash = hashPassword(parsed.data.password);
    // Always force public registrations to standard 'user' role (ignore any role field in request body)
    const result = db
      .prepare(`INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, 'user')`)
      .run(email, parsed.data.name, passwordHash);

    const user = db.prepare('SELECT id, email, name, role, token_version FROM users WHERE id = ?').get(result.lastInsertRowid);
    const token = signSessionToken(user);
    const csrfToken = setAuthCookies(res, token);
    res.status(201).json({
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
      token,
      csrfToken,
    });
  });

  const loginSchema = z.object({
    email: z.string().email().max(120),
    password: z.string().min(1).max(128),
  });

  router.post('/auth/login', authLimiter, (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid email or password format' });
    }
    const email = parsed.data.email.trim().toLowerCase();
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const token = signSessionToken(user);
    const csrfToken = setAuthCookies(res, token);
    res.json({
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
      token,
      csrfToken,
    });
  });

  router.post('/auth/logout', auth.optionalAuth, (req, res) => {
    if (req.user) {
      db.prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ?').run(req.user.id);
    }
    clearAuthCookies(res);
    res.json({ ok: true });
  });

  router.get('/auth/me', auth.optionalAuth, (req, res) => {
    if (!req.user) return res.json({ user: null });
    res.json({ user: { id: req.user.id, email: req.user.email, name: req.user.name, role: req.user.role } });
  });

  router.get('/branches', (_req, res) => {
    const branches = db.prepare('SELECT * FROM branches ORDER BY id').all();
    const halls = db.prepare('SELECT * FROM halls ORDER BY id').all();
    res.json({
      branches,
      halls: halls.map((h) => ({
        ...h,
        rows: JSON.parse(h.rows_json),
        vip_rows: JSON.parse(h.vip_rows_json),
        features: JSON.parse(h.features_json),
      })),
    });
  });

  router.get('/payments/config', (_req, res) => {
    res.json({
      mode: config.paymentMode,
      stripePublishableKey: config.paymentMode === 'stripe' ? config.stripePublishableKey : null,
      currency: config.currency,
      stripeCurrency: config.stripeCurrency,
      iqdToStripeRate: config.iqdToStripeRate,
    });
  });

  router.get('/movies', (_req, res) => {
    const fallbackPoster = `${config.basePath}/posters/fallback.svg`;
    const rows = db
      .prepare('SELECT * FROM movies WHERE is_active = 1 ORDER BY id DESC')
      .all();
    res.json({
      movies: rows.map((m) => ({
        ...m,
        poster_url: m.poster_url || fallbackPoster,
        cover_url: m.cover_url || m.poster_url || fallbackPoster,
        default_price_cents: m.default_price_cents ?? (config.currency === 'IQD' ? 1500000 : 1500),
        currency: config.currency,
        genres: JSON.parse(m.genres_json),
      })),
    });
  });

  router.get('/schedule', (req, res) => {
    releaseExpiredBookings(db);
    const weekParam = req.query.week === 'next' ? 'next' : 'this';
    const branchId = req.query.branchId ? Number(req.query.branchId) : null;
    const nowIso = new Date().toISOString();

    const schedules = db
      .prepare(
        `SELECT * FROM weekly_schedules WHERE status = 'published' ORDER BY week_start_date ASC`
      )
      .all();

    const targetSchedule =
      weekParam === 'next' ? schedules[1] || null : schedules[0] || null;

    if (!targetSchedule) {
      return res.json({ schedule: null, days: [], showtimes: [] });
    }

    let sql = `
      SELECT s.*,
             m.slug AS movie_slug, m.title_en, m.title_ar, m.description_en, m.description_ar,
             m.poster_url, m.cover_url, m.duration_minutes, m.genres_json, m.age_rating, m.cast_note,
             b.name_en AS branch_name_en, b.name_ar AS branch_name_ar, b.city AS branch_city,
             h.name_en AS hall_name_en, h.name_ar AS hall_name_ar, h.tier AS hall_tier,
             h.seats_per_row, h.rows_json, h.vip_surcharge_cents,
             (SELECT COUNT(*) FROM booking_seats bs WHERE bs.showtime_id = s.id AND bs.status IN ('locked', 'confirmed')) AS taken_seats_count
      FROM showtimes s
      JOIN movies m ON m.id = s.movie_id
      JOIN branches b ON b.id = s.branch_id
      JOIN halls h ON h.id = s.hall_id
      WHERE s.schedule_id = ?
        AND s.status = 'active'
        AND m.is_active = 1
        AND s.start_time_utc > ?
    `;
    const params = [targetSchedule.id, nowIso];
    if (branchId && Number.isInteger(branchId)) {
      sql += ' AND s.branch_id = ?';
      params.push(branchId);
    }
    sql += ' ORDER BY s.start_time_utc ASC';

    const showtimes = db.prepare(sql).all(...params).map((s) => {
      const totalCapacity = JSON.parse(s.rows_json).length * s.seats_per_row;
      return {
        ...s,
        genres: JSON.parse(s.genres_json),
        total_capacity: totalCapacity,
        available_seats_count: Math.max(0, totalCapacity - s.taken_seats_count),
      };
    });

    // Build 7-day calendar strip for the schedule
    const days = [];
    const start = new Date(`${targetSchedule.week_start_date}T00:00:00Z`);
    for (let i = 0; i < 7; i++) {
      const d = new Date(start);
      d.setUTCDate(start.getUTCDate() + i);
      const dateStr = d.toISOString().slice(0, 10);
      const count = showtimes.filter((st) => st.show_date === dateStr).length;
      days.push({ date: dateStr, showtimeCount: count });
    }

    res.json({ schedule: targetSchedule, days, showtimes });
  });

  router.get('/showtimes/:id/seats', (req, res) => {
    releaseExpiredBookings(db);
    const showtimeId = Number(req.params.id);
    if (!Number.isInteger(showtimeId) || showtimeId <= 0) {
      return res.status(400).json({ error: 'Invalid showtime ID' });
    }

    const showtime = db
      .prepare(
        `SELECT s.*, m.title_en, m.title_ar, m.poster_url, m.duration_minutes,
                b.name_en AS branch_name_en, b.name_ar AS branch_name_ar,
                h.name_en AS hall_name_en, h.name_ar AS hall_name_ar, h.tier AS hall_tier,
                h.rows_json, h.seats_per_row, h.vip_rows_json, h.vip_surcharge_cents, h.features_json
         FROM showtimes s
         JOIN movies m ON m.id = s.movie_id
         JOIN branches b ON b.id = s.branch_id
         JOIN halls h ON h.id = s.hall_id
         JOIN weekly_schedules ws ON ws.id = s.schedule_id
         WHERE s.id = ? AND s.status = 'active' AND ws.status = 'published' AND m.is_active = 1`
      )
      .get(showtimeId);

    if (!showtime) {
      return res.status(404).json({ error: 'Showtime not found or unavailable' });
    }

    const takenSeats = db
      .prepare(
        `SELECT seat_id, status FROM booking_seats WHERE showtime_id = ? AND status IN ('locked', 'confirmed')`
      )
      .all(showtimeId);

    res.json({
      showtime: {
        ...showtime,
        rows: JSON.parse(showtime.rows_json),
        vip_rows: JSON.parse(showtime.vip_rows_json),
        features: JSON.parse(showtime.features_json),
      },
      takenSeats,
    });
  });

  const promoValidateSchema = z.object({
    showtimeId: z.number().int().positive(),
    seatIds: z.array(z.string().regex(/^[A-Z]\d{1,2}$/)).min(1).max(10),
    promoCode: z.string().trim().min(1).max(40),
    cardBrand: z.string().trim().max(30).optional(),
    issuerBank: z.string().trim().max(40).optional(),
  });

  router.post('/promo/validate', promoLimiter, auth.optionalAuth, (req, res) => {
    const parsed = promoValidateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid promo validation request' });
    }

    const { showtimeId, seatIds, promoCode, cardBrand, issuerBank } = parsed.data;
    const showtime = db
      .prepare(`SELECT * FROM showtimes WHERE id = ? AND status = 'active'`)
      .get(showtimeId);
    if (!showtime) {
      return res.status(404).json({ error: 'Showtime not found' });
    }
    const hall = db.prepare('SELECT * FROM halls WHERE id = ?').get(showtime.hall_id);

    try {
      const pricing = calculateServerPricing({
        db,
        showtime,
        hall,
        seatIds,
        promoCodeStr: promoCode,
        cardBrand,
        issuerBank,
        userId: req.user?.id || null,
      });

      res.json({
        valid: true,
        subtotalCents: pricing.subtotalCents,
        discountCents: pricing.discountCents,
        taxCents: pricing.taxCents,
        totalCents: pricing.totalCents,
        currency: pricing.currency,
        promoSummary: {
          code: pricing.promo.code,
          benefitType: pricing.promo.benefit_type,
          eligibleCardBrands: pricing.promo.eligible_card_brands_json
            ? JSON.parse(pricing.promo.eligible_card_brands_json)
            : null,
          eligibleIssuerBanks: pricing.promo.eligible_issuer_banks_json
            ? JSON.parse(pricing.promo.eligible_issuer_banks_json)
            : null,
        },
      });
    } catch (err) {
      res.status(err.status || 400).json({
        valid: false,
        errorCode: err.errorCode || 'PROMO_ERROR',
        error: err.message,
      });
    }
  });

  return router;
}
