import express from 'express';
import Stripe from 'stripe';
import { z } from 'zod';
import { config } from '../config.js';
import { releaseExpiredBookings } from '../db.js';
import {
  bookingLimiter,
  generateOpaqueToken,
  sha256,
  signWebhookPayload,
  verifyWebhookSignature,
} from '../security.js';
import { calculateServerPricing } from '../services/pricing.js';

let cachedStripe = null;
let cachedStripeKey = null;

function getStripeClient() {
  if (!config.stripeSecretKey) return null;
  if (cachedStripe && cachedStripeKey === config.stripeSecretKey) return cachedStripe;
  cachedStripe = new Stripe(config.stripeSecretKey);
  cachedStripeKey = config.stripeSecretKey;
  return cachedStripe;
}

export function computeStripeCharge(booking) {
  const stripeCurrency = (config.stripeCurrency || 'usd').toLowerCase();
  const bookingCurrency = String(booking.currency || 'IQD').toUpperCase();
  if (bookingCurrency.toLowerCase() === stripeCurrency) {
    return {
      amount: Math.max(50, Math.round(Number(booking.total_cents))),
      currency: stripeCurrency,
    };
  }
  if (bookingCurrency === 'IQD' && stripeCurrency !== 'iqd') {
    const rate = config.iqdToStripeRate > 0 ? config.iqdToStripeRate : 1310;
    const dinars = Number(booking.total_cents) / 100;
    const convertedMinor = Math.round((dinars / rate) * 100);
    return {
      amount: Math.max(50, convertedMinor),
      currency: stripeCurrency,
    };
  }
  return {
    amount: Math.max(50, Math.round(Number(booking.total_cents))),
    currency: stripeCurrency,
  };
}

export function createBookingsRouter(db, auth) {
  const router = express.Router();

  const createBookingSchema = z.object({
    showtimeId: z.number().int().positive(),
    seatIds: z.array(z.string().regex(/^[A-Z]\d{1,2}$/)).min(1).max(10),
    promoCode: z.string().trim().max(40).optional().default(''),
    cardBrand: z.string().trim().max(30).optional(),
    issuerBank: z.string().trim().max(40).optional(),
    idempotencyKey: z.string().trim().min(8).max(100),
  });

  router.post('/bookings', bookingLimiter, auth.optionalAuth, (req, res) => {
    const parsed = createBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid booking payload', details: parsed.error.flatten() });
    }

    releaseExpiredBookings(db);

    const { showtimeId, seatIds, promoCode, cardBrand, issuerBank, idempotencyKey } = parsed.data;

    // Idempotency check
    const existingByKey = db
      .prepare('SELECT * FROM bookings WHERE idempotency_key = ?')
      .get(idempotencyKey);
    if (existingByKey) {
      const seats = db
        .prepare('SELECT seat_id, is_vip, price_cents FROM booking_seats WHERE booking_id = ?')
        .all(existingByKey.id);
      return res.status(200).json({
        booking: existingByKey,
        seats,
        idempotentReplay: true,
      });
    }

    const showtime = db
      .prepare(
        `SELECT s.* FROM showtimes s
         JOIN weekly_schedules ws ON ws.id = s.schedule_id
         JOIN movies m ON m.id = s.movie_id
         WHERE s.id = ? AND s.status = 'active' AND ws.status = 'published' AND m.is_active = 1`
      )
      .get(showtimeId);

    if (!showtime) {
      return res.status(404).json({ error: 'Showtime not found or not published' });
    }

    if (new Date(showtime.start_time_utc) <= new Date()) {
      return res.status(400).json({ error: 'Cannot book a showtime in the past' });
    }

    const hall = db.prepare('SELECT * FROM halls WHERE id = ?').get(showtime.hall_id);

    let pricing;
    try {
      pricing = calculateServerPricing({
        db,
        showtime,
        hall,
        seatIds,
        promoCodeStr: promoCode,
        cardBrand,
        issuerBank,
        userId: req.user?.id || null,
      });
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message, errorCode: err.errorCode });
    }

    const bookingRef = `BK-${generateOpaqueToken(5).toUpperCase()}`;
    const barcodeCode = `TKT-${generateOpaqueToken(6).toUpperCase()}`;
    const accessToken = generateOpaqueToken(20);
    const accessTokenHash = sha256(accessToken);
    const expiresAtUtc = new Date(Date.now() + config.seatLockTtlSeconds * 1000).toISOString();

    db.exec('BEGIN IMMEDIATE');
    try {
      const insertBooking = db.prepare(`
        INSERT INTO bookings (
          booking_ref, access_token_hash, user_id, showtime_id, status, payment_status,
          ticket_count, subtotal_cents, discount_cents, tax_cents, total_cents, currency,
          promo_code_id, idempotency_key, barcode_code, ticket_status, expires_at_utc
        ) VALUES (?, ?, ?, ?, 'pending', 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'valid', ?)
      `);

      const bookingId = insertBooking.run(
        bookingRef,
        accessTokenHash,
        req.user?.id || null,
        showtime.id,
        pricing.seatItems.length,
        pricing.subtotalCents,
        pricing.discountCents,
        pricing.taxCents,
        pricing.totalCents,
        pricing.currency,
        pricing.promo?.id || null,
        idempotencyKey,
        barcodeCode,
        expiresAtUtc
      ).lastInsertRowid;

      const insertSeat = db.prepare(`
        INSERT INTO booking_seats (booking_id, showtime_id, seat_id, is_vip, price_cents, status)
        VALUES (?, ?, ?, ?, ?, 'locked')
      `);

      for (const s of pricing.seatItems) {
        insertSeat.run(bookingId, showtime.id, s.seatId, s.isVip ? 1 : 0, s.priceCents);
      }

      db.exec('COMMIT');

      const created = db.prepare('SELECT id, booking_ref, barcode_code, ticket_status, showtime_id, status, payment_status, ticket_count, subtotal_cents, discount_cents, tax_cents, total_cents, currency, expires_at_utc, created_at FROM bookings WHERE id = ?').get(bookingId);
      res.status(201).json({
        booking: created,
        accessToken,
        seats: pricing.seatItems,
      });
    } catch (err) {
      db.exec('ROLLBACK');
      if (String(err.message).includes('UNIQUE constraint failed')) {
        return res.status(409).json({
          error: 'One or more selected seats are already reserved or locked by another customer',
        });
      }
      throw err;
    }
  });

  // Protected booking lookup: logged-in user sees own bookings; guest must provide ref + accessToken
  router.get('/bookings', auth.optionalAuth, (req, res) => {
    releaseExpiredBookings(db);
    const ref = req.query.ref ? String(req.query.ref).trim() : null;
    const accessToken = req.get('x-booking-token') || (req.query.token ? String(req.query.token) : null);

    let rows = [];
    if (req.user) {
      rows = db
        .prepare(
          `SELECT b.*, s.show_date, s.display_time_local, s.format,
                  m.title_en, m.title_ar, m.poster_url,
                  br.name_en AS branch_name_en, br.name_ar AS branch_name_ar,
                  h.name_en AS hall_name_en, h.name_ar AS hall_name_ar
           FROM bookings b
           JOIN showtimes s ON s.id = b.showtime_id
           JOIN movies m ON m.id = s.movie_id
           JOIN branches br ON br.id = s.branch_id
           JOIN halls h ON h.id = s.hall_id
           WHERE b.user_id = ?
           ORDER BY b.created_at DESC`
        )
        .all(req.user.id);
    } else if (ref && accessToken) {
      const tokenHash = sha256(accessToken);
      const row = db
        .prepare(
          `SELECT b.*, s.show_date, s.display_time_local, s.format,
                  m.title_en, m.title_ar, m.poster_url,
                  br.name_en AS branch_name_en, br.name_ar AS branch_name_ar,
                  h.name_en AS hall_name_en, h.name_ar AS hall_name_ar
           FROM bookings b
           JOIN showtimes s ON s.id = b.showtime_id
           JOIN movies m ON m.id = s.movie_id
           JOIN branches br ON br.id = s.branch_id
           JOIN halls h ON h.id = s.hall_id
           WHERE b.booking_ref = ? AND b.access_token_hash = ?`
        )
        .get(ref, tokenHash);
      if (!row) {
        return res.status(403).json({ error: 'Invalid booking reference or access token' });
      }
      rows = [row];
    } else {
      return res.status(401).json({ error: 'Authentication or booking access token required' });
    }

    const seatsStmt = db.prepare('SELECT seat_id, is_vip, price_cents, status FROM booking_seats WHERE booking_id = ?');
    const enriched = rows.map((b) => {
      const { access_token_hash: _hidden, ...safeBooking } = b;
      return {
        ...safeBooking,
        seats: seatsStmt.all(b.id),
      };
    });

    res.json({ bookings: enriched });
  });

  router.post('/bookings/:ref/cancel', auth.optionalAuth, (req, res) => {
    const ref = String(req.params.ref).trim();
    const accessToken = req.get('x-booking-token') || req.body?.accessToken || null;

    const booking = db.prepare('SELECT * FROM bookings WHERE booking_ref = ?').get(ref);
    if (!booking) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    const isAdmin = req.user?.role === 'admin' || req.user?.role === 'owner';
    const isOwner = req.user && booking.user_id === req.user.id;
    const hasGuestToken = accessToken && sha256(accessToken) === booking.access_token_hash;

    if (!isAdmin && !isOwner && !hasGuestToken) {
      return res.status(403).json({ error: 'Not authorized to cancel this booking' });
    }

    if (booking.status === 'cancelled' || booking.status === 'refunded') {
      return res.status(400).json({ error: 'Booking is already cancelled' });
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      const nextStatus = booking.payment_status === 'paid' ? 'refunded' : 'cancelled';
      const nextPayStatus = booking.payment_status === 'paid' ? 'refunded' : 'failed';
      db.prepare(`UPDATE bookings SET status = ?, payment_status = ? WHERE id = ?`).run(
        nextStatus,
        nextPayStatus,
        booking.id
      );
      db.prepare(`UPDATE booking_seats SET status = 'released' WHERE booking_id = ?`).run(booking.id);
      db.exec('COMMIT');
      res.json({ ok: true, status: nextStatus, paymentStatus: nextPayStatus });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });

  const paymentIntentSchema = z.object({
    bookingRef: z.string().trim().min(4),
    accessToken: z.string().trim().min(10).optional(),
    idempotencyKey: z.string().trim().min(8).max(100),
    cardBrand: z.enum(['visa', 'mastercard', 'mada', 'amex']).optional(),
    issuerBank: z.string().trim().max(40).optional(),
  });

  router.post('/payments/create-intent', bookingLimiter, auth.optionalAuth, async (req, res) => {
    releaseExpiredBookings(db);
    const parsed = paymentIntentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid payment intent payload' });
    }

    const { bookingRef, accessToken, idempotencyKey, cardBrand, issuerBank } = parsed.data;
    const booking = db.prepare('SELECT * FROM bookings WHERE booking_ref = ?').get(bookingRef);
    if (!booking) return res.status(404).json({ error: 'Booking not found' });

    const isOwner = req.user && booking.user_id === req.user.id;
    const hasToken = accessToken && sha256(accessToken) === booking.access_token_hash;
    if (!isOwner && !hasToken) {
      return res.status(403).json({ error: 'Unauthorized booking access' });
    }

    if (booking.status !== 'pending') {
      return res.status(400).json({ error: `Booking is ${booking.status} and cannot be paid` });
    }

    const existingAttempt = db
      .prepare('SELECT * FROM payment_attempts WHERE idempotency_key = ?')
      .get(idempotencyKey);

    if (config.paymentMode === 'stripe') {
      const stripe = getStripeClient();
      if (!stripe) {
        return res.status(503).json({
          error: 'Stripe secret key is not configured on the server. Add STRIPE_SECRET_KEY to .env.',
        });
      }
      if (!config.stripePublishableKey) {
        return res.status(503).json({
          error: 'Stripe publishable key is not configured on the server. Add STRIPE_PUBLISHABLE_KEY to .env.',
        });
      }

      try {
        if (existingAttempt && existingAttempt.provider === 'stripe') {
          const existingPi = await stripe.paymentIntents.retrieve(existingAttempt.provider_intent_id);
          return res.json({
            intentId: existingPi.id,
            clientSecret: existingPi.client_secret,
            publishableKey: config.stripePublishableKey,
            amountCents: existingAttempt.amount_cents,
            currency: existingAttempt.currency,
            displayTotalCents: booking.total_cents,
            displayCurrency: booking.currency,
            mode: 'stripe',
            idempotentReplay: true,
          });
        }

        const charge = computeStripeCharge(booking);
        const pi = await stripe.paymentIntents.create(
          {
            amount: charge.amount,
            currency: charge.currency,
            automatic_payment_methods: { enabled: true },
            metadata: {
              bookingId: String(booking.id),
              bookingRef: booking.booking_ref,
              displayTotalCents: String(booking.total_cents),
              displayCurrency: String(booking.currency),
            },
          },
          { idempotencyKey }
        );

        db.prepare(`
          INSERT INTO payment_attempts (booking_id, provider, provider_intent_id, idempotency_key, amount_cents, currency, card_brand, issuer_bank, status)
          VALUES (?, 'stripe', ?, ?, ?, ?, ?, ?, 'created')
        `).run(
          booking.id,
          pi.id,
          idempotencyKey,
          charge.amount,
          charge.currency.toUpperCase(),
          cardBrand || null,
          issuerBank || null
        );

        return res.json({
          intentId: pi.id,
          clientSecret: pi.client_secret,
          publishableKey: config.stripePublishableKey,
          amountCents: charge.amount,
          currency: charge.currency.toUpperCase(),
          displayTotalCents: booking.total_cents,
          displayCurrency: booking.currency,
          mode: 'stripe',
        });
      } catch (err) {
        return res.status(502).json({
          error: err.message || 'Failed to initialize Stripe payment intent',
        });
      }
    }

    if (existingAttempt) {
      return res.json({
        intentId: existingAttempt.provider_intent_id,
        amountCents: existingAttempt.amount_cents,
        currency: existingAttempt.currency,
        displayTotalCents: booking.total_cents,
        displayCurrency: booking.currency,
        mode: config.paymentMode,
        idempotentReplay: true,
      });
    }

    const intentId = `pi_${config.paymentMode}_${generateOpaqueToken(10)}`;
    db.prepare(`
      INSERT INTO payment_attempts (booking_id, provider, provider_intent_id, idempotency_key, amount_cents, currency, card_brand, issuer_bank, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'created')
    `).run(
      booking.id,
      config.paymentMode,
      intentId,
      idempotencyKey,
      booking.total_cents,
      booking.currency,
      cardBrand || null,
      issuerBank || null
    );

    res.json({
      intentId,
      amountCents: booking.total_cents,
      currency: booking.currency,
      displayTotalCents: booking.total_cents,
      displayCurrency: booking.currency,
      mode: config.paymentMode,
    });
  });

  // Backend verification endpoint for Stripe Payment Element (never trusts client status blindly)
  const verifyStripeSchema = z.object({
    bookingRef: z.string().trim().min(4),
    intentId: z.string().trim().min(5),
    accessToken: z.string().trim().min(10).optional(),
  });

  router.post('/payments/verify-stripe', bookingLimiter, auth.optionalAuth, async (req, res) => {
    const parsed = verifyStripeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid payment verification payload' });
    }
    const stripe = getStripeClient();
    if (!stripe) {
      return res.status(503).json({ error: 'Stripe is not configured on the server' });
    }

    const { bookingRef, intentId, accessToken } = parsed.data;
    const booking = db.prepare('SELECT * FROM bookings WHERE booking_ref = ?').get(bookingRef);
    if (!booking) return res.status(404).json({ error: 'Booking not found' });

    const isOwner = req.user && booking.user_id === req.user.id;
    const hasToken = accessToken && sha256(accessToken) === booking.access_token_hash;
    if (!isOwner && !hasToken) {
      return res.status(403).json({ error: 'Unauthorized booking access' });
    }

    try {
      const pi = await stripe.paymentIntents.retrieve(intentId, {
        expand: ['latest_charge'],
      });
      if (pi.metadata?.bookingRef !== booking.booking_ref) {
        return res.status(403).json({ error: 'PaymentIntent does not match this booking' });
      }
      if (pi.status !== 'succeeded') {
        return res.status(400).json({
          error: `Payment not completed yet (status: ${pi.status})`,
          status: pi.status,
        });
      }

      const cardDetails = pi.latest_charge?.payment_method_details?.card || null;
      const result = finalizePaymentOutcome(db, {
        eventId: `verify_${pi.id}`,
        eventType: 'payment_intent.succeeded',
        intentId: pi.id,
        amountCents: pi.amount,
        currency: pi.currency.toUpperCase(),
        cardBrand: cardDetails?.brand || null,
        last4: cardDetails?.last4 || null,
      });

      return res.status(result.status).json({
        ...result.body,
        verified: true,
        paymentStatus: 'paid',
      });
    } catch (err) {
      return res.status(502).json({ error: err.message || 'Unable to verify payment with Stripe' });
    }
  });

  // Real Stripe Webhook Endpoint (uses raw request body mounted in server/app.js)
  router.post('/webhooks/stripe', (req, res) => {
    const stripe = getStripeClient();
    const sig = req.get('stripe-signature');
    if (!stripe || !config.stripeWebhookSecret) {
      return res.status(503).json({ error: 'Stripe webhook is not configured on the server' });
    }
    if (!sig) {
      return res.status(400).json({ error: 'Missing stripe-signature header' });
    }

    let event;
    try {
      event = stripe.webhooks.constructEvent(req.body, sig, config.stripeWebhookSecret);
    } catch (err) {
      return res.status(400).json({ error: `Invalid Stripe webhook signature: ${err.message}` });
    }

    if (event.type === 'payment_intent.succeeded' || event.type === 'payment_intent.payment_failed') {
      const pi = event.data.object;
      const cardDetails = pi.charges?.data?.[0]?.payment_method_details?.card || null;
      const result = finalizePaymentOutcome(db, {
        eventId: event.id,
        eventType: event.type,
        intentId: pi.id,
        amountCents: pi.amount,
        currency: String(pi.currency || '').toUpperCase(),
        cardBrand: cardDetails?.brand || null,
        last4: cardDetails?.last4 || null,
        failureReason: pi.last_payment_error?.message || null,
      });
      return res.status(result.status).json(result.body);
    }

    return res.status(200).json({ ok: true, ignored: event.type });
  });

  // Mock Payment Element completion endpoint: builds a signed webhook event internally and routes it through the exact same webhook verifier
  const mockCompleteSchema = z.object({
    intentId: z.string().trim().min(5),
    outcome: z.enum(['succeeded', 'failed']),
    cardBrand: z.enum(['visa', 'mastercard', 'mada', 'amex']).default('visa'),
    issuerBank: z.string().trim().max(40).optional(),
    last4: z.string().regex(/^\d{4}$/).default('4242'),
    failureReason: z.string().max(120).optional(),
  });

  router.post('/payments/mock-complete', bookingLimiter, (req, res) => {
    if (config.paymentMode !== 'mock') {
      return res.status(403).json({ error: 'Mock payment endpoint is disabled in live mode' });
    }
    const parsed = mockCompleteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid mock payment payload' });
    }
    const attempt = db
      .prepare('SELECT * FROM payment_attempts WHERE provider_intent_id = ?')
      .get(parsed.data.intentId);
    if (!attempt) return res.status(404).json({ error: 'Payment attempt not found' });

    const eventPayload = JSON.stringify({
      eventId: `evt_${generateOpaqueToken(12)}`,
      eventType: parsed.data.outcome === 'succeeded' ? 'payment_intent.succeeded' : 'payment_intent.payment_failed',
      intentId: attempt.provider_intent_id,
      bookingId: attempt.booking_id,
      amountCents: attempt.amount_cents,
      currency: attempt.currency,
      cardBrand: parsed.data.cardBrand,
      issuerBank: parsed.data.issuerBank || null,
      last4: parsed.data.last4,
      failureReason: parsed.data.failureReason || null,
    });

    const sig = signWebhookPayload(eventPayload);
    const result = processSignedWebhook(db, eventPayload, sig);
    res.status(result.status).json(result.body);
  });

  // Real/Mock Signed Webhook Endpoint
  router.post('/webhooks/payment', (req, res) => {
    const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    const sig = req.get('x-webhook-signature');
    const result = processSignedWebhook(db, rawBody, sig);
    res.status(result.status).json(result.body);
  });

  return router;
}

export function processSignedWebhook(db, rawBody, signatureHeader) {
  if (!verifyWebhookSignature(rawBody, signatureHeader)) {
    return { status: 401, body: { error: 'Invalid webhook signature' } };
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return { status: 400, body: { error: 'Malformed webhook JSON' } };
  }

  if (!event?.eventId || !event?.intentId || !event?.eventType) {
    return { status: 400, body: { error: 'Incomplete webhook event' } };
  }

  return finalizePaymentOutcome(db, {
    eventId: event.eventId,
    eventType: event.eventType,
    intentId: event.intentId,
    amountCents: event.amountCents,
    currency: event.currency,
    cardBrand: event.cardBrand || null,
    issuerBank: event.issuerBank || null,
    last4: event.last4 || null,
    failureReason: event.failureReason || null,
  });
}

export function finalizePaymentOutcome(
  db,
  {
    eventId,
    eventType,
    intentId,
    amountCents,
    currency,
    cardBrand = null,
    issuerBank = null,
    last4 = null,
    failureReason = null,
  }
) {
  if (!eventId || !intentId || !eventType) {
    return { status: 400, body: { error: 'Incomplete payment event' } };
  }

  // Prevent duplicate event processing
  const alreadyProcessed = db
    .prepare('SELECT id FROM webhook_events WHERE event_id = ?')
    .get(eventId);
  if (alreadyProcessed) {
    return { status: 200, body: { ok: true, duplicate: true } };
  }

  const attempt = db
    .prepare('SELECT * FROM payment_attempts WHERE provider_intent_id = ?')
    .get(intentId);
  if (!attempt) {
    return { status: 404, body: { error: 'Payment attempt not found' } };
  }

  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(attempt.booking_id);
  if (!booking) {
    return { status: 404, body: { error: 'Booking not found' } };
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('INSERT INTO webhook_events (event_id, event_type) VALUES (?, ?)').run(
      eventId,
      eventType
    );

    if (eventType === 'payment_intent.succeeded') {
      const normalizedCurrency = String(currency || '').toUpperCase();
      if (
        Number(amountCents) !== Number(attempt.amount_cents) ||
        normalizedCurrency !== String(attempt.currency || '').toUpperCase()
      ) {
        db.exec('ROLLBACK');
        return { status: 400, body: { error: 'Payment amount or currency mismatch' } };
      }

      if (booking.status !== 'pending') {
        db.exec('COMMIT');
        return { status: 200, body: { ok: true, bookingRef: booking.booking_ref, note: `Booking already ${booking.status}` } };
      }

      // Verify card eligibility on server if promo code has card restrictions
      if (booking.promo_code_id) {
        const promo = db.prepare('SELECT * FROM promo_codes WHERE id = ?').get(booking.promo_code_id);
        if (promo?.eligible_card_brands_json) {
          const brands = JSON.parse(promo.eligible_card_brands_json).map((b) => b.toLowerCase());
          if (brands.length > 0 && (!cardBrand || !brands.includes(cardBrand.toLowerCase()))) {
            db.prepare(`UPDATE payment_attempts SET status = 'failed', failure_reason = ? WHERE id = ?`).run(
              'Card brand not eligible for applied promo code',
              attempt.id
            );
            db.exec('COMMIT');
            return {
              status: 400,
              body: { error: 'هذا الكود غير متاح لنوع البطاقة المستخدمة' },
            };
          }
        }

        // Atomic promo usage increment
        const updatedPromo = db
          .prepare(
            `UPDATE promo_codes SET current_uses = current_uses + 1 WHERE id = ? AND current_uses < max_total_uses`
          )
          .run(booking.promo_code_id);
        if (updatedPromo.changes === 0) {
          db.exec('ROLLBACK');
          return { status: 409, body: { error: 'Promo code usage limit reached' } };
        }
      }

      db.prepare(
        `UPDATE payment_attempts SET status = 'succeeded', card_brand = ?, issuer_bank = ?, last4 = ? WHERE id = ?`
      ).run(cardBrand, issuerBank, last4, attempt.id);

      db.prepare(
        `UPDATE bookings SET status = 'confirmed', payment_status = 'paid', barcode_code = COALESCE(barcode_code, ?), ticket_status = 'valid' WHERE id = ? AND status = 'pending'`
      ).run(`TKT-${generateOpaqueToken(6).toUpperCase()}`, booking.id);

      db.prepare(
        `UPDATE booking_seats SET status = 'confirmed' WHERE booking_id = ? AND status = 'locked'`
      ).run(booking.id);
    } else if (eventType === 'payment_intent.payment_failed') {
      db.prepare(
        `UPDATE payment_attempts SET status = 'failed', failure_reason = ? WHERE id = ?`
      ).run(failureReason || 'Card declined', attempt.id);
      db.prepare(
        `UPDATE bookings SET status = 'cancelled', payment_status = 'failed' WHERE id = ? AND status = 'pending'`
      ).run(booking.id);
      db.prepare(
        `UPDATE booking_seats SET status = 'released' WHERE booking_id = ? AND status = 'locked'`
      ).run(booking.id);
    }

    db.exec('COMMIT');
    return { status: 200, body: { ok: true, bookingRef: booking.booking_ref } };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
