import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createDatabase } from '../server/db.js';
import { seedIfEmpty } from '../server/seed.js';
import { createApp } from '../server/app.js';
import { hashPassword, signWebhookPayload } from '../server/security.js';

function startTestServer() {
  const db = createDatabase(':memory:');
  seedIfEmpty(db);
  // Seed one owner, one admin, and two standard users for RBAC & IDOR tests
  db.prepare(`INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, 'owner')`).run(
    'owner@test.local',
    'Test Owner',
    hashPassword('OwnerStrongPass!123')
  );
  db.prepare(`INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, 'admin')`).run(
    'admin@test.local',
    'Test Admin',
    hashPassword('AdminStrongPass!123')
  );
  db.prepare(`INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, 'user')`).run(
    'alice@test.local',
    'Alice',
    hashPassword('CustomerPass!123')
  );
  db.prepare(`INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, 'user')`).run(
    'bob@test.local',
    'Bob',
    hashPassword('CustomerPass!123')
  );

  const app = createApp(db);
  return new Promise((resolve) => {
    const server = app.listen(0, () => {
      const { port } = server.address();
      const origin = `http://127.0.0.1:${port}`;
      resolve({ db, server, origin, baseUrl: `${origin}/api` });
    });
  });
}

async function loginAs(baseUrl, email, password) {
  const res = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200);
  return res.json();
}

async function seedTestMovieShowtimeAndVouchers(baseUrl, adminToken) {
  const schRes = await fetch(`${baseUrl}/schedule?week=this`).then((r) => r.json());
  const branchesRes = await fetch(`${baseUrl}/branches`).then((r) => r.json());
  const branchId = branchesRes.branches[0].id;
  const hallId = branchesRes.halls.find((h) => h.branch_id === branchId).id;

  const movieRes = await fetch(`${baseUrl}/admin/movies`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      title_en: 'Test Feature',
      description_en: 'Test movie for automated verification',
      duration_minutes: 120,
      language: 'English',
      subtitle_language: 'Arabic',
      genres: ['Drama'],
      age_rating: 'PG-13',
      default_price_cents: 1500000,
    }),
  }).then((r) => r.json());

  const futureDate = schRes.days[schRes.days.length - 1].date;
  const stRes = await fetch(`${baseUrl}/admin/showtimes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      schedule_id: schRes.schedule.id,
      movie_id: movieRes.id,
      branch_id: branchId,
      hall_id: hallId,
      show_date: futureDate,
      display_time_local: '19:30',
      format: '2D',
      language: 'English',
      subtitle_language: 'Arabic',
      base_price_cents: 1500000,
    }),
  }).then((r) => r.json());

  // Create active test voucher via Admin API
  const futureExpiry = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const voucherRes = await fetch(`${baseUrl}/admin/promos`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      code: 'SAVE20',
      benefit_type: 'percent_discount',
      value_int: 20,
      ends_at_utc: futureExpiry,
      max_total_uses: 100,
    }),
  });
  assert.equal(voucherRes.status, 201);

  return {
    scheduleId: schRes.schedule.id,
    movieId: movieRes.id,
    branchId,
    hallId,
    showtimeId: stRes.id,
    showDate: futureDate,
    displayTime: '19:30',
  };
}

test('1. No Avengers or old orange #fd6500 in src/ and empty movies by default', async (t) => {
  const srcFiles = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else srcFiles.push(full);
    }
  }
  walk(path.join(process.cwd(), 'src'));
  for (const file of srcFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(/avengers/i.test(content), false, `Found Avengers reference in ${file}`);
    assert.equal(/fd6500/i.test(content), false, `Found old orange color #fd6500 in ${file}`);
  }

  const { server, baseUrl } = await startTestServer();
  t.after(() => server.close());

  const moviesRes = await fetch(`${baseUrl}/movies`).then((r) => r.json());
  assert.equal(moviesRes.movies.length, 0, 'Movies tab must start empty by default');
  const schRes = await fetch(`${baseUrl}/schedule?week=this`).then((r) => r.json());
  assert.equal(schRes.showtimes.length, 0, 'Showtimes must start empty by default');
});

test('2. Weekly schedule & RBAC & Overlap & Voucher & Barcode Redeem & Race Condition & IDOR', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => server.close());

  // Unauthenticated admin access -> 401
  const unauthAdmin = await fetch(`${baseUrl}/admin/movies`);
  assert.equal(unauthAdmin.status, 401);

  // User login & RBAC -> 403 on admin routes
  const aliceAuth = await loginAs(baseUrl, 'alice@test.local', 'CustomerPass!123');
  const bobAuth = await loginAs(baseUrl, 'bob@test.local', 'CustomerPass!123');
  const custAdmin = await fetch(`${baseUrl}/admin/movies`, {
    headers: { Authorization: `Bearer ${aliceAuth.token}` },
  });
  assert.equal(custAdmin.status, 403);

  // Admin login & add movie/showtime/voucher
  const adminAuth = await loginAs(baseUrl, 'admin@test.local', 'AdminStrongPass!123');
  const seeded = await seedTestMovieShowtimeAndVouchers(baseUrl, adminAuth.token);

  // Overlapping showtime rejection (409)
  const overlapRes = await fetch(`${baseUrl}/admin/showtimes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminAuth.token}`,
    },
    body: JSON.stringify({
      schedule_id: seeded.scheduleId,
      movie_id: seeded.movieId,
      branch_id: seeded.branchId,
      hall_id: seeded.hallId,
      show_date: seeded.showDate,
      display_time_local: seeded.displayTime,
      format: '2D',
      language: 'English',
      subtitle_language: 'Arabic',
      base_price_cents: 500000,
    }),
  });
  assert.equal(overlapRes.status, 409);

  // Voucher validation: unknown code rejected, valid SAVE20 accepted
  const badVoucher = await fetch(`${baseUrl}/promo/validate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      showtimeId: seeded.showtimeId,
      seatIds: ['A1'],
      promoCode: 'DOESNOTEXIST',
    }),
  });
  assert.equal(badVoucher.status, 400);

  const validVoucher = await fetch(`${baseUrl}/promo/validate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      showtimeId: seeded.showtimeId,
      seatIds: ['A1'],
      promoCode: 'SAVE20',
    }),
  });
  assert.equal(validVoucher.status, 200);
  const validVoucherJson = await validVoucher.json();
  assert.equal(validVoucherJson.discountCents, 300000); // 20% of 1500000

  // Concurrent seat booking race condition on seat A1
  const [race1, race2] = await Promise.all([
    fetch(`${baseUrl}/bookings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${aliceAuth.token}`,
      },
      body: JSON.stringify({
        showtimeId: seeded.showtimeId,
        seatIds: ['A1'],
        promoCode: 'SAVE20',
        idempotencyKey: 'race-key-alice-001',
      }),
    }),
    fetch(`${baseUrl}/bookings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bobAuth.token}`,
      },
      body: JSON.stringify({
        showtimeId: seeded.showtimeId,
        seatIds: ['A1'],
        idempotencyKey: 'race-key-bob-001',
      }),
    }),
  ]);

  const statuses = [race1.status, race2.status].sort();
  assert.deepEqual(statuses, [201, 409]);

  const winnerRes = race1.status === 201 ? race1 : race2;
  const winnerToken = race1.status === 201 ? aliceAuth.token : bobAuth.token;
  const loserToken = race1.status === 201 ? bobAuth.token : aliceAuth.token;
  const winnerData = await winnerRes.json();
  assert.match(winnerData.booking.barcode_code, /^TKT-[A-F0-9]+$/);
  assert.equal(winnerData.booking.ticket_status, 'valid');

  const winnerKey = race1.status === 201 ? 'race-key-alice-001' : 'race-key-bob-001';
  // Idempotency replay returns 200 with idempotentReplay: true
  const replayRes = await fetch(`${baseUrl}/bookings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${winnerToken}`,
    },
    body: JSON.stringify({
      showtimeId: seeded.showtimeId,
      seatIds: ['A1'],
      idempotencyKey: winnerKey,
    }),
  });
  assert.equal(replayRes.status, 200);
  const replayJson = await replayRes.json();
  assert.equal(replayJson.idempotentReplay, true);

  // IDOR protection: loser cannot cancel winner's booking
  const idorCancel = await fetch(`${baseUrl}/bookings/${winnerData.booking.booking_ref}/cancel`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${loserToken}` },
  });
  assert.equal(idorCancel.status, 403);

  // Create payment intent & test invalid webhook signature + valid completion
  const intentRes = await fetch(`${baseUrl}/payments/create-intent`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${winnerToken}`,
    },
    body: JSON.stringify({
      bookingRef: winnerData.booking.booking_ref,
      idempotencyKey: 'pi-test-001',
    }),
  }).then((r) => r.json());

  const badWebhook = await fetch(`${baseUrl}/webhooks/payment`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-webhook-signature': '0000',
    },
    body: JSON.stringify({ eventId: 'evt_bad', eventType: 'payment_intent.succeeded', intentId: intentRes.intentId }),
  });
  assert.equal(badWebhook.status, 401);

  const mockComplete = await fetch(`${baseUrl}/payments/mock-complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      intentId: intentRes.intentId,
      outcome: 'succeeded',
      cardBrand: 'visa',
      last4: '4242',
    }),
  });
  assert.equal(mockComplete.status, 200);

  // Admin looks up ticket by barcode, redeems once (200 -> used), second redeem fails (409)
  const lookupRes = await fetch(
    `${baseUrl}/admin/tickets/lookup?code=${encodeURIComponent(winnerData.booking.barcode_code)}`,
    { headers: { Authorization: `Bearer ${adminAuth.token}` } }
  );
  assert.equal(lookupRes.status, 200);
  const lookupJson = await lookupRes.json();
  assert.equal(lookupJson.ticket.ticket_status, 'valid');

  const redeem1 = await fetch(`${baseUrl}/admin/tickets/redeem`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminAuth.token}`,
    },
    body: JSON.stringify({ code: winnerData.booking.barcode_code }),
  });
  assert.equal(redeem1.status, 200);
  const redeem1Json = await redeem1.json();
  assert.equal(redeem1Json.ticket.ticket_status, 'used');

  const redeem2 = await fetch(`${baseUrl}/admin/tickets/redeem`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminAuth.token}`,
    },
    body: JSON.stringify({ code: winnerData.booking.barcode_code }),
  });
  assert.equal(redeem2.status, 409);

  // Verify webhook replay prevention directly
  const replayPayload = JSON.stringify({
    eventId: 'evt_replay_test_1',
    eventType: 'payment_intent.succeeded',
    intentId: intentRes.intentId,
    amountCents: intentRes.amountCents,
    currency: intentRes.currency,
  });
  const sig = signWebhookPayload(replayPayload);
  const w1 = await fetch(`${baseUrl}/webhooks/payment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-webhook-signature': sig },
    body: replayPayload,
  });
  assert.equal(w1.status, 200);
  const w2 = await fetch(`${baseUrl}/webhooks/payment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-webhook-signature': sig },
    body: replayPayload,
  });
  const w2Json = await w2.json();
  assert.equal(w2Json.duplicate, true);
});

test('3. Public register forces user role & Owner-only Admin promotion/revocation', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => server.close());

  const regRes = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Mallory',
      email: 'mallory@test.local',
      password: 'MalloryPassword!123',
      role: 'owner',
    }),
  });
  assert.equal(regRes.status, 201);
  const regData = await regRes.json();
  assert.equal(regData.user.role, 'user');

  const adminAuth = await loginAs(baseUrl, 'admin@test.local', 'AdminStrongPass!123');
  const adminUsersRes = await fetch(`${baseUrl}/admin/users`, {
    headers: { Authorization: `Bearer ${adminAuth.token}` },
  });
  assert.equal(adminUsersRes.status, 403);

  const ownerAuth = await loginAs(baseUrl, 'owner@test.local', 'OwnerStrongPass!123');
  const grantRes = await fetch(`${baseUrl}/admin/users/${regData.user.id}/role`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ownerAuth.token}`,
    },
    body: JSON.stringify({ role: 'admin' }),
  });
  assert.equal(grantRes.status, 200);

  const malloryAdminLogin = await loginAs(baseUrl, 'mallory@test.local', 'MalloryPassword!123');
  assert.equal(malloryAdminLogin.user.role, 'admin');

  const revokeRes = await fetch(`${baseUrl}/admin/users/${regData.user.id}/role`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ownerAuth.token}`,
    },
    body: JSON.stringify({ role: 'user' }),
  });
  assert.equal(revokeRes.status, 200);

  const revokedTokenRes = await fetch(`${baseUrl}/admin/movies`, {
    headers: { Authorization: `Bearer ${malloryAdminLogin.token}` },
  });
  assert.equal(revokedTokenRes.status, 401);
});

test('4. Poster upload, voucher CRUD, dynamic price editing & Stripe config', async (t) => {
  const { server, origin, baseUrl } = await startTestServer();
  let uploadedFilePath = null;
  t.after(() => {
    server.close();
    if (uploadedFilePath && fs.existsSync(uploadedFilePath)) {
      fs.unlinkSync(uploadedFilePath);
    }
  });

  const adminAuth = await loginAs(baseUrl, 'admin@test.local', 'AdminStrongPass!123');

  // Upload minimal valid 1x1 PNG poster
  const pngBytes = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360606060000000050001a5f645400000000049454e44ae426082',
    'hex'
  );
  const form = new FormData();
  form.append('poster', new Blob([pngBytes], { type: 'image/png' }), 'test-poster.png');

  const uploadRes = await fetch(`${baseUrl}/admin/upload-poster`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminAuth.token}` },
    body: form,
  });
  assert.equal(uploadRes.status, 201);
  const uploadJson = await uploadRes.json();
  uploadedFilePath = path.join(process.cwd(), 'server', 'uploads', path.basename(uploadJson.url));

  const servedPoster = await fetch(`${origin}${uploadJson.url}`);
  assert.equal(servedPoster.status, 200);

  // Admin creates & deletes voucher
  const vRes = await fetch(`${baseUrl}/admin/promos`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminAuth.token}`,
    },
    body: JSON.stringify({
      code: 'TEMP10',
      benefit_type: 'percent_discount',
      value_int: 10,
      ends_at_utc: '2030-12-31',
      max_total_uses: 50,
    }),
  });
  assert.equal(vRes.status, 201);
  const vData = await vRes.json();

  const toggleRes = await fetch(`${baseUrl}/admin/promos/${vData.promo.id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminAuth.token}`,
    },
    body: JSON.stringify({ is_active: false }),
  });
  assert.equal(toggleRes.status, 200);

  const delRes = await fetch(`${baseUrl}/admin/promos/${vData.promo.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminAuth.token}` },
  });
  assert.equal(delRes.status, 200);

  // Payment config defaults to offline mock mode
  const payCfg = await fetch(`${baseUrl}/payments/config`).then((r) => r.json());
  assert.equal(payCfg.mode, 'mock');
});
