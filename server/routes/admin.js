import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { z } from 'zod';
import { config } from '../config.js';
import { generateOpaqueToken } from '../security.js';
import { hasOverlappingShowtime } from '../services/schedule.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

function detectImageExtension(buffer) {
  if (buffer.length < 12) return null;
  // PNG
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return '.png';
  // JPEG
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return '.jpg';
  // WEBP
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return '.webp';
  }
  return null;
}

export function createAdminRouter(db, auth) {
  const router = express.Router();
  router.use(auth.requireAdmin);

  function logAudit(userId, action, entityType, entityId, details = {}) {
    db.prepare(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, details_json) VALUES (?, ?, ?, ?, ?)`
    ).run(userId, action, entityType, String(entityId), JSON.stringify(details));
  }

  router.post('/upload-poster', upload.single('poster'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const ext = detectImageExtension(req.file.buffer);
    if (!ext) {
      return res.status(400).json({ error: 'Invalid image file. Only PNG, JPEG, or WebP allowed.' });
    }
    fs.mkdirSync(config.uploadsDir, { recursive: true });
    const filename = `poster-${generateOpaqueToken(12)}${ext}`;
    fs.writeFileSync(path.join(config.uploadsDir, filename), req.file.buffer);
    logAudit(req.user.id, 'UPLOAD_POSTER', 'media', filename);
    res.status(201).json({ url: `/uploads/${filename}` });
  });

  // Movies CRUD
  router.get('/movies', (_req, res) => {
    const movies = db.prepare('SELECT * FROM movies ORDER BY id DESC').all().map((m) => ({
      ...m,
      genres: JSON.parse(m.genres_json),
    }));
    res.json({ movies });
  });

  const movieSchema = z.object({
    title_en: z.string().trim().min(2).max(120),
    title_ar: z.string().trim().min(1).max(120).optional(),
    description_en: z.string().trim().min(2).max(1000),
    description_ar: z.string().trim().min(2).max(1000).optional(),
    poster_url: z.string().trim().max(2048).optional().nullable(),
    cover_url: z.string().trim().max(2048).optional().nullable(),
    duration_minutes: z.number().int().min(30).max(360),
    language: z.string().trim().min(2).max(40),
    subtitle_language: z.string().trim().min(2).max(40),
    genres: z.array(z.string().trim().min(1).max(40)).min(1).max(6),
    age_rating: z.string().trim().min(1).max(10),
    cast_note: z.string().trim().max(200).optional().default(''),
    default_price_cents: z.number().int().min(100).max(100000000).optional(),
    is_active: z.boolean().optional().default(true),
  });

  const fallbackPosterUrl = `${config.basePath}/posters/fallback.svg`;

  router.post('/movies', (req, res) => {
    const parsed = movieSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid movie fields', details: parsed.error.flatten() });
    }
    const d = parsed.data;
    const slug = `${d.title_en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'movie'}-${generateOpaqueToken(3)}`;
    const posterUrl = d.poster_url && d.poster_url.trim() ? d.poster_url.trim() : fallbackPosterUrl;
    const coverUrl = d.cover_url && d.cover_url.trim() ? d.cover_url.trim() : posterUrl;
    const defaultPrice = d.default_price_cents ?? (config.currency === 'IQD' ? 1500000 : 1500);
    const result = db.prepare(`
      INSERT INTO movies (slug, title_en, title_ar, description_en, description_ar, poster_url, cover_url, duration_minutes, language, subtitle_language, genres_json, age_rating, cast_note, default_price_cents, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      slug, d.title_en, d.title_ar || d.title_en, d.description_en, d.description_ar || d.description_en,
      posterUrl, coverUrl, d.duration_minutes,
      d.language, d.subtitle_language, JSON.stringify(d.genres),
      d.age_rating, d.cast_note, defaultPrice, d.is_active ? 1 : 0
    );
    logAudit(req.user.id, 'CREATE_MOVIE', 'movie', result.lastInsertRowid, {
      title_en: d.title_en,
      poster_url: posterUrl,
      default_price_cents: defaultPrice,
    });
    res.status(201).json({
      id: result.lastInsertRowid,
      slug,
      poster_url: posterUrl,
      default_price_cents: defaultPrice,
    });
  });

  const updateMovieSchema = movieSchema.partial().extend({
    syncShowtimes: z.boolean().optional(),
  });

  router.patch('/movies/:id', (req, res) => {
    const id = Number(req.params.id);
    const parsed = updateMovieSchema.safeParse(req.body);
    if (!Number.isInteger(id) || !parsed.success) {
      return res.status(400).json({ error: 'Invalid movie update payload', details: parsed.error?.flatten() });
    }
    const existing = db.prepare('SELECT * FROM movies WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Movie not found' });

    const d = parsed.data;
    const nextPosterUrl =
      d.poster_url !== undefined
        ? (d.poster_url && d.poster_url.trim() ? d.poster_url.trim() : fallbackPosterUrl)
        : existing.poster_url;
    const nextCoverUrl =
      d.cover_url !== undefined
        ? (d.cover_url && d.cover_url.trim() ? d.cover_url.trim() : nextPosterUrl)
        : (d.poster_url !== undefined ? nextPosterUrl : existing.cover_url);
    const nextPrice = d.default_price_cents ?? existing.default_price_cents;

    db.prepare(`
      UPDATE movies SET
        title_en = ?, title_ar = ?, description_en = ?, description_ar = ?,
        poster_url = ?, cover_url = ?, duration_minutes = ?, language = ?,
        subtitle_language = ?, genres_json = ?, age_rating = ?, cast_note = ?,
        default_price_cents = ?, is_active = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      d.title_en ?? existing.title_en,
      d.title_ar ?? existing.title_ar,
      d.description_en ?? existing.description_en,
      d.description_ar ?? existing.description_ar,
      nextPosterUrl,
      nextCoverUrl,
      d.duration_minutes ?? existing.duration_minutes,
      d.language ?? existing.language,
      d.subtitle_language ?? existing.subtitle_language,
      d.genres ? JSON.stringify(d.genres) : existing.genres_json,
      d.age_rating ?? existing.age_rating,
      d.cast_note ?? existing.cast_note,
      nextPrice,
      d.is_active !== undefined ? (d.is_active ? 1 : 0) : existing.is_active,
      id
    );

    let updatedShowtimes = 0;
    if (d.default_price_cents !== undefined && d.syncShowtimes) {
      const info = db.prepare(`
        UPDATE showtimes
        SET base_price_cents = ?
        WHERE movie_id = ? AND status = 'active' AND start_time_utc > ?
      `).run(nextPrice, id, new Date().toISOString());
      updatedShowtimes = info.changes;
    }

    logAudit(req.user.id, 'UPDATE_MOVIE', 'movie', id, {
      default_price_cents: nextPrice,
      synced_showtimes: updatedShowtimes,
    });
    res.json({ ok: true, poster_url: nextPosterUrl, default_price_cents: nextPrice, updatedShowtimes });
  });

  // Schedules
  router.get('/schedules', (_req, res) => {
    const schedules = db.prepare(`
      SELECT ws.*, u.email AS updated_by_email,
             (SELECT COUNT(*) FROM showtimes s WHERE s.schedule_id = ws.id AND s.status = 'active') AS showtime_count
      FROM weekly_schedules ws
      LEFT JOIN users u ON u.id = ws.updated_by
      ORDER BY ws.week_start_date DESC
    `).all();
    res.json({ schedules });
  });

  const scheduleSchema = z.object({
    title: z.string().trim().min(3).max(100),
    week_start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    week_end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  });

  router.post('/schedules', (req, res) => {
    const parsed = scheduleSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid schedule data' });
    const d = parsed.data;
    const id = db.prepare(
      `INSERT INTO weekly_schedules (title, week_start_date, week_end_date, status, updated_by) VALUES (?, ?, ?, 'draft', ?)`
    ).run(d.title, d.week_start_date, d.week_end_date, req.user.id).lastInsertRowid;
    logAudit(req.user.id, 'CREATE_SCHEDULE', 'weekly_schedule', id, d);
    res.status(201).json({ id, status: 'draft' });
  });

  router.post('/schedules/:id/copy-draft', (req, res) => {
    const sourceId = Number(req.params.id);
    const source = db.prepare('SELECT * FROM weekly_schedules WHERE id = ?').get(sourceId);
    if (!source) return res.status(404).json({ error: 'Source schedule not found' });

    const newStart = new Date(`${source.week_start_date}T00:00:00Z`);
    newStart.setUTCDate(newStart.getUTCDate() + 7);
    const newEnd = new Date(newStart);
    newEnd.setUTCDate(newStart.getUTCDate() + 6);

    db.exec('BEGIN IMMEDIATE');
    try {
      const newId = db.prepare(
        `INSERT INTO weekly_schedules (title, week_start_date, week_end_date, status, updated_by) VALUES (?, ?, ?, 'draft', ?)`
      ).run(
        `${source.title} (Draft Copy)`,
        newStart.toISOString().slice(0, 10),
        newEnd.toISOString().slice(0, 10),
        req.user.id
      ).lastInsertRowid;

      const sourceShowtimes = db.prepare(`SELECT * FROM showtimes WHERE schedule_id = ? AND status = 'active'`).all(sourceId);
      const insertSt = db.prepare(`
        INSERT INTO showtimes (schedule_id, movie_id, branch_id, hall_id, show_date, start_time_utc, end_time_utc, display_time_local, format, language, subtitle_language, base_price_cents, currency, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
      `);
      for (const s of sourceShowtimes) {
        const d1 = new Date(`${s.show_date}T00:00:00Z`);
        d1.setUTCDate(d1.getUTCDate() + 7);
        const st1 = new Date(s.start_time_utc);
        st1.setUTCDate(st1.getUTCDate() + 7);
        const et1 = new Date(s.end_time_utc);
        et1.setUTCDate(et1.getUTCDate() + 7);
        insertSt.run(
          newId, s.movie_id, s.branch_id, s.hall_id,
          d1.toISOString().slice(0, 10), st1.toISOString(), et1.toISOString(),
          s.display_time_local, s.format, s.language, s.subtitle_language,
          s.base_price_cents, s.currency
        );
      }
      logAudit(req.user.id, 'COPY_SCHEDULE_DRAFT', 'weekly_schedule', newId, { from: sourceId });
      db.exec('COMMIT');
      res.status(201).json({ id: newId, status: 'draft' });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });

  router.patch('/schedules/:id/status', (req, res) => {
    const id = Number(req.params.id);
    const parsed = z.object({ status: z.enum(['draft', 'published', 'archived']) }).safeParse(req.body);
    if (!Number.isInteger(id) || !parsed.success) return res.status(400).json({ error: 'Invalid status' });

    const existing = db.prepare('SELECT * FROM weekly_schedules WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Schedule not found' });

    db.prepare(
      `UPDATE weekly_schedules SET status = ?, updated_by = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(parsed.data.status, req.user.id, id);
    logAudit(req.user.id, 'UPDATE_SCHEDULE_STATUS', 'weekly_schedule', id, { status: parsed.data.status });
    res.json({ ok: true });
  });

  // Showtimes
  router.get('/showtimes', (req, res) => {
    const scheduleId = req.query.scheduleId ? Number(req.query.scheduleId) : null;
    let sql = `
      SELECT s.*, m.title_en, m.title_ar, m.poster_url, h.name_en AS hall_name_en, b.name_en AS branch_name_en,
             (SELECT COUNT(*) FROM bookings bk WHERE bk.showtime_id = s.id AND bk.status = 'confirmed') AS confirmed_bookings
      FROM showtimes s
      JOIN movies m ON m.id = s.movie_id
      JOIN halls h ON h.id = s.hall_id
      JOIN branches b ON b.id = s.branch_id
    `;
    const params = [];
    if (scheduleId) {
      sql += ' WHERE s.schedule_id = ?';
      params.push(scheduleId);
    }
    sql += ' ORDER BY s.start_time_utc ASC';
    res.json({ showtimes: db.prepare(sql).all(...params) });
  });

  const showtimeSchema = z.object({
    schedule_id: z.number().int().positive(),
    movie_id: z.number().int().positive(),
    branch_id: z.number().int().positive(),
    hall_id: z.number().int().positive(),
    show_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    display_time_local: z.string().regex(/^\d{2}:\d{2}$/),
    timezone_offset: z.string().regex(/^[+-]\d{2}:\d{2}$/).optional().default('+03:00'),
    format: z.enum(['2D', '3D', 'IMAX']).default('2D'),
    language: z.string().trim().min(2).max(40),
    subtitle_language: z.string().trim().min(2).max(40),
    base_price_cents: z.number().int().min(100).max(100000000),
  });

  router.post('/showtimes', (req, res) => {
    const parsed = showtimeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid showtime payload', details: parsed.error.flatten() });
    }
    const d = parsed.data;
    const movie = db.prepare('SELECT * FROM movies WHERE id = ?').get(d.movie_id);
    const hall = db.prepare('SELECT * FROM halls WHERE id = ? AND branch_id = ?').get(d.hall_id, d.branch_id);
    if (!movie || !hall) {
      return res.status(404).json({ error: 'Movie or Hall not found for selected branch' });
    }

    const startDt = new Date(`${d.show_date}T${d.display_time_local}:00${d.timezone_offset}`);
    if (Number.isNaN(startDt.getTime())) {
      return res.status(400).json({ error: 'Invalid show date or time' });
    }
    const endDt = new Date(startDt.getTime() + (movie.duration_minutes + hall.cleaning_minutes) * 60 * 1000);

    const conflict = hasOverlappingShowtime(db, {
      hallId: d.hall_id,
      startUtc: startDt.toISOString(),
      endUtc: endDt.toISOString(),
    });
    if (conflict) {
      return res.status(409).json({
        error: `Hall time conflict with existing showtime #${conflict.id} (${conflict.display_time_local}) including ${hall.cleaning_minutes}m cleaning buffer`,
      });
    }

    const id = db.prepare(`
      INSERT INTO showtimes (schedule_id, movie_id, branch_id, hall_id, show_date, start_time_utc, end_time_utc, display_time_local, format, language, subtitle_language, base_price_cents, currency, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
    `).run(
      d.schedule_id, d.movie_id, d.branch_id, d.hall_id,
      d.show_date, startDt.toISOString(), endDt.toISOString(),
      d.display_time_local, d.format, d.language, d.subtitle_language,
      d.base_price_cents, config.currency
    ).lastInsertRowid;

    logAudit(req.user.id, 'CREATE_SHOWTIME', 'showtime', id, d);
    res.status(201).json({ id, start_time_utc: startDt.toISOString(), end_time_utc: endDt.toISOString() });
  });

  const updateShowtimeSchema = z.object({
    base_price_cents: z.number().int().min(100).max(100000000).optional(),
    format: z.enum(['2D', '3D', 'IMAX']).optional(),
    show_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    display_time_local: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    timezone_offset: z.string().regex(/^[+-]\d{2}:\d{2}$/).optional().default('+03:00'),
  });

  router.patch('/showtimes/:id', (req, res) => {
    const id = Number(req.params.id);
    const parsed = updateShowtimeSchema.safeParse(req.body);
    if (!Number.isInteger(id) || !parsed.success) {
      return res.status(400).json({ error: 'Invalid showtime update payload' });
    }
    const existing = db.prepare('SELECT * FROM showtimes WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Showtime not found' });

    const d = parsed.data;
    const nextDate = d.show_date ?? existing.show_date;
    const nextTime = d.display_time_local ?? existing.display_time_local;
    let nextStartUtc = existing.start_time_utc;
    let nextEndUtc = existing.end_time_utc;

    if (d.show_date !== undefined || d.display_time_local !== undefined) {
      const movie = db.prepare('SELECT * FROM movies WHERE id = ?').get(existing.movie_id);
      const hall = db.prepare('SELECT * FROM halls WHERE id = ?').get(existing.hall_id);
      const startDt = new Date(`${nextDate}T${nextTime}:00${d.timezone_offset}`);
      if (Number.isNaN(startDt.getTime())) {
        return res.status(400).json({ error: 'Invalid show date or time' });
      }
      const endDt = new Date(startDt.getTime() + (movie.duration_minutes + hall.cleaning_minutes) * 60 * 1000);
      const conflict = hasOverlappingShowtime(db, {
        hallId: existing.hall_id,
        startUtc: startDt.toISOString(),
        endUtc: endDt.toISOString(),
        excludeShowtimeId: id,
      });
      if (conflict) {
        return res.status(409).json({
          error: `Hall time conflict with existing showtime #${conflict.id} (${conflict.display_time_local})`,
        });
      }
      nextStartUtc = startDt.toISOString();
      nextEndUtc = endDt.toISOString();
    }

    const nextPrice = d.base_price_cents ?? existing.base_price_cents;
    const nextFormat = d.format ?? existing.format;

    db.prepare(`
      UPDATE showtimes
      SET show_date = ?, display_time_local = ?, start_time_utc = ?, end_time_utc = ?, format = ?, base_price_cents = ?
      WHERE id = ?
    `).run(nextDate, nextTime, nextStartUtc, nextEndUtc, nextFormat, nextPrice, id);

    logAudit(req.user.id, 'UPDATE_SHOWTIME', 'showtime', id, {
      base_price_cents: nextPrice,
      show_date: nextDate,
      display_time_local: nextTime,
      format: nextFormat,
    });
    res.json({ ok: true, base_price_cents: nextPrice });
  });

  router.delete('/showtimes/:id', (req, res) => {
    const id = Number(req.params.id);
    const forceRefund = req.query.forceCancelWithRefund === 'true';
    const reason = req.body?.reason || 'Showtime cancelled by cinema management';

    const showtime = db.prepare('SELECT * FROM showtimes WHERE id = ?').get(id);
    if (!showtime) return res.status(404).json({ error: 'Showtime not found' });

    const confirmedCount = db
      .prepare(`SELECT COUNT(*) AS c FROM bookings WHERE showtime_id = ? AND status = 'confirmed'`)
      .get(id).c;

    if (confirmedCount > 0 && !forceRefund) {
      return res.status(409).json({
        error: `Cannot delete showtime with ${confirmedCount} confirmed booking(s). Confirm explicit cancellation & refund.`,
        confirmedBookings: confirmedCount,
      });
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(`UPDATE showtimes SET status = 'cancelled', cancellation_reason = ? WHERE id = ?`).run(reason, id);
      if (confirmedCount > 0) {
        db.prepare(
          `UPDATE bookings SET status = 'refunded', payment_status = 'refunded' WHERE showtime_id = ? AND status IN ('confirmed', 'pending')`
        ).run(id);
        db.prepare(`UPDATE booking_seats SET status = 'released' WHERE showtime_id = ?`).run(id);
      }
      logAudit(req.user.id, 'CANCEL_SHOWTIME', 'showtime', id, { confirmedCount, reason });
      db.exec('COMMIT');
      res.json({ ok: true, refundedBookings: confirmedCount });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });

  // Owner-only Role Management
  router.get('/users', auth.requireOwner, (_req, res) => {
    const users = db.prepare(`
      SELECT id, email, name, role, created_at
      FROM users
      ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, id ASC
    `).all();
    res.json({ users });
  });

  const updateRoleSchema = z.object({
    role: z.enum(['admin', 'user']),
  });

  router.patch('/users/:id/role', auth.requireOwner, (req, res) => {
    const targetId = Number(req.params.id);
    const parsed = updateRoleSchema.safeParse(req.body);
    if (!Number.isInteger(targetId) || !parsed.success) {
      return res.status(400).json({ error: 'Invalid role update request' });
    }
    const target = db.prepare('SELECT id, email, name, role FROM users WHERE id = ?').get(targetId);
    if (!target) {
      return res.status(404).json({ error: 'User not found' });
    }
    if (target.role === 'owner') {
      return res.status(403).json({ error: 'Cannot modify owner account role' });
    }
    const newRole = parsed.data.role;
    db.prepare(`UPDATE users SET role = ?, token_version = token_version + 1 WHERE id = ?`).run(
      newRole,
      targetId
    );
    logAudit(
      req.user.id,
      newRole === 'admin' ? 'GRANT_ADMIN' : 'REVOKE_ADMIN',
      'user',
      targetId,
      { email: target.email, previousRole: target.role, newRole }
    );
    res.json({ user: { id: target.id, email: target.email, name: target.name, role: newRole } });
  });

  // Vouchers / Promo Codes CRUD
  router.get('/promos', (_req, res) => {
    const promos = db.prepare('SELECT * FROM promo_codes ORDER BY id DESC').all();
    res.json({ promos });
  });

  const createPromoSchema = z.object({
    code: z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9_-]+$/),
    benefit_type: z.enum(['percent_discount', 'fixed_discount', 'fixed_price']),
    value_int: z.number().int().positive().max(100000000),
    ends_at_utc: z.string().trim().min(10).max(40),
    max_total_uses: z.number().int().min(1).max(1000000).default(100),
    max_uses_per_user: z.number().int().min(1).max(1000).default(1),
    min_tickets: z.number().int().min(1).max(20).default(1),
    min_order_cents: z.number().int().min(0).max(100000000).default(0),
    is_active: z.boolean().optional().default(true),
  });

  router.post('/promos', (req, res) => {
    const parsed = createPromoSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid voucher fields', details: parsed.error.flatten() });
    }
    const d = parsed.data;
    const normalizedCode = d.code.trim().toUpperCase();
    if (d.benefit_type === 'percent_discount' && d.value_int > 100) {
      return res.status(400).json({ error: 'Percent discount cannot exceed 100%' });
    }
    const existing = db.prepare('SELECT id FROM promo_codes WHERE code = ? COLLATE NOCASE').get(normalizedCode);
    if (existing) {
      return res.status(409).json({ error: `Voucher code "${normalizedCode}" already exists` });
    }
    const endsDate = new Date(d.ends_at_utc.includes('T') ? d.ends_at_utc : `${d.ends_at_utc}T23:59:59Z`);
    if (Number.isNaN(endsDate.getTime())) {
      return res.status(400).json({ error: 'Invalid expiry date' });
    }
    const startsUtc = new Date(Date.now() - 60 * 1000).toISOString();
    const result = db.prepare(`
      INSERT INTO promo_codes (
        code, benefit_type, value_int, currency, starts_at_utc, ends_at_utc,
        max_total_uses, max_uses_per_user, current_uses, is_active, min_tickets, min_order_cents
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
    `).run(
      normalizedCode,
      d.benefit_type,
      d.value_int,
      config.currency,
      startsUtc,
      endsDate.toISOString(),
      d.max_total_uses,
      d.max_uses_per_user,
      d.is_active ? 1 : 0,
      d.min_tickets,
      d.min_order_cents
    );
    logAudit(req.user.id, 'CREATE_VOUCHER', 'promo_code', result.lastInsertRowid, { code: normalizedCode });
    res.status(201).json({
      promo: db.prepare('SELECT * FROM promo_codes WHERE id = ?').get(result.lastInsertRowid),
    });
  });

  router.patch('/promos/:id', (req, res) => {
    const id = Number(req.params.id);
    const parsed = z
      .object({
        is_active: z.boolean().optional(),
        max_total_uses: z.number().int().min(1).max(1000000).optional(),
        ends_at_utc: z.string().trim().min(10).max(40).optional(),
      })
      .safeParse(req.body);
    if (!Number.isInteger(id) || !parsed.success) {
      return res.status(400).json({ error: 'Invalid voucher update payload' });
    }
    const existing = db.prepare('SELECT * FROM promo_codes WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Voucher not found' });

    const nextActive = parsed.data.is_active !== undefined ? (parsed.data.is_active ? 1 : 0) : existing.is_active;
    const nextMax = parsed.data.max_total_uses ?? existing.max_total_uses;
    let nextEnds = existing.ends_at_utc;
    if (parsed.data.ends_at_utc) {
      const dt = new Date(
        parsed.data.ends_at_utc.includes('T')
          ? parsed.data.ends_at_utc
          : `${parsed.data.ends_at_utc}T23:59:59Z`
      );
      if (Number.isNaN(dt.getTime())) {
        return res.status(400).json({ error: 'Invalid expiry date' });
      }
      nextEnds = dt.toISOString();
    }

    db.prepare('UPDATE promo_codes SET is_active = ?, max_total_uses = ?, ends_at_utc = ? WHERE id = ?').run(
      nextActive,
      nextMax,
      nextEnds,
      id
    );
    logAudit(req.user.id, 'UPDATE_VOUCHER', 'promo_code', id, { is_active: nextActive, max_total_uses: nextMax });
    res.json({ ok: true, promo: db.prepare('SELECT * FROM promo_codes WHERE id = ?').get(id) });
  });

  router.delete('/promos/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid voucher ID' });
    const existing = db.prepare('SELECT * FROM promo_codes WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Voucher not found' });
    db.prepare('UPDATE bookings SET promo_code_id = NULL WHERE promo_code_id = ?').run(id);
    db.prepare('DELETE FROM promo_codes WHERE id = ?').run(id);
    logAudit(req.user.id, 'DELETE_VOUCHER', 'promo_code', id, { code: existing.code });
    res.json({ ok: true });
  });

  // Ticket / Barcode Verification & Redemption
  function fetchTicketByCode(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) return null;
    const ticket = db
      .prepare(`
        SELECT b.id, b.booking_ref, b.barcode_code, b.ticket_status, b.used_at, b.status,
               b.payment_status, b.ticket_count, b.subtotal_cents, b.discount_cents,
               b.tax_cents, b.total_cents, b.currency, b.created_at,
               s.show_date, s.display_time_local, s.format,
               m.title_en, m.title_ar, m.poster_url,
               br.name_en AS branch_name_en, br.name_ar AS branch_name_ar,
               h.name_en AS hall_name_en, h.name_ar AS hall_name_ar,
               u.email AS used_by_email
        FROM bookings b
        JOIN showtimes s ON s.id = b.showtime_id
        JOIN movies m ON m.id = s.movie_id
        JOIN branches br ON br.id = s.branch_id
        JOIN halls h ON h.id = s.hall_id
        LEFT JOIN users u ON u.id = b.used_by
        WHERE UPPER(COALESCE(b.barcode_code, '')) = ? OR UPPER(b.booking_ref) = ?
      `)
      .get(code, code);
    if (!ticket) return null;
    const seats = db
      .prepare('SELECT seat_id, is_vip, price_cents, status FROM booking_seats WHERE booking_id = ?')
      .all(ticket.id);
    return { ...ticket, seats };
  }

  router.get('/tickets/lookup', (req, res) => {
    const code = String(req.query.code || '').trim();
    if (!code) return res.status(400).json({ error: 'Please enter a barcode or booking reference' });
    const ticket = fetchTicketByCode(code);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found for this barcode' });
    res.json({ ticket });
  });

  router.post('/tickets/redeem', (req, res) => {
    const parsed = z.object({ code: z.string().trim().min(3).max(80) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid ticket code' });
    const ticket = fetchTicketByCode(parsed.data.code);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
    if (ticket.status !== 'confirmed' || ticket.payment_status !== 'paid') {
      return res.status(400).json({
        error: `Ticket cannot be used (booking status: ${ticket.status}, payment: ${ticket.payment_status})`,
        ticket,
      });
    }
    if (ticket.ticket_status === 'used') {
      return res.status(409).json({
        error: `Ticket was already used${ticket.used_at ? ` at ${ticket.used_at}` : ''}`,
        ticket,
      });
    }

    const updated = db
      .prepare(
        `UPDATE bookings SET ticket_status = 'used', used_at = datetime('now'), used_by = ? WHERE id = ? AND ticket_status = 'valid'`
      )
      .run(req.user.id, ticket.id);

    if (updated.changes === 0) {
      return res.status(409).json({ error: 'Ticket was already redeemed' });
    }

    logAudit(req.user.id, 'REDEEM_TICKET', 'booking', ticket.id, {
      barcode_code: ticket.barcode_code,
      booking_ref: ticket.booking_ref,
    });
    res.json({ ok: true, ticket: fetchTicketByCode(ticket.barcode_code || ticket.booking_ref) });
  });

  router.get('/audit-logs', (_req, res) => {
    const logs = db.prepare(`
      SELECT a.*, u.email AS actor_email
      FROM audit_logs a
      LEFT JOIN users u ON u.id = a.actor_user_id
      ORDER BY a.id DESC
      LIMIT 100
    `).all();
    res.json({ logs });
  });

  return router;
}
