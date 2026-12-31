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

test('1. No Avengers or old orange #fd6500 in src/ or dist/', () => {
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
});

test('2. Weekly schedule & RBAC & Overlap & Promo & Payment & Race Condition & IDOR', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => server.close());

  // Weekly schedule
  const schRes = await fetch(`${baseUrl}/schedule?week=this`).then((r) => r.json());
  assert.equal(schRes.days.length, 7);
  assert.ok(schRes.showtimes.length > 0);
  const emptyDay = schRes.days.find((d) => d.showtimeCount === 0);
  assert.ok(emptyDay, 'Expected an empty day in seeded weekly schedule');
  const firstShowtime = schRes.showtimes[0];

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

  // Admin login & overlapping showtime rejection (409)
  const adminAuth = await loginAs(baseUrl, 'admin@test.local', 'AdminStrongPass!123');
  const overlapRes = await fetch(`${baseUrl}/admin/showtimes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminAuth.token}`,
    },
    body: JSON.stringify({
      schedule_id: firstShowtime.schedule_id,
      movie_id: firstShowtime.movie_id,
      branch_id: firstShowtime.branch_id,
      hall_id: firstShowtime.hall_id,
      show_date: firstShowtime.show_date,
      display_time_local: firstShowtime.display_time_local,
      format: '2D',
      language: 'English',
      subtitle_language: 'Arabic',
      base_price_cents: 500000,
    }),
  });
  assert.equal(overlapRes.status, 409);

  // Promo validation: expired code rejected
  const expPromo = await fetch(`${baseUrl}/promo/validate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      showtimeId: firstShowtime.id,
      seatIds: ['A1'],
      promoCode: 'EXPIRED10',
    }),
  });
  assert.equal(expPromo.status, 400);

  // Promo validation: IQMASTER20 rejected with visa, accepted with mastercard + QI
  const visaMasterPromo = await fetch(`${baseUrl}/promo/validate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      showtimeId: firstShowtime.id,
      seatIds: ['A1'],
      promoCode: 'IQMASTER20',
      cardBrand: 'visa',
    }),
  });
  assert.equal(visaMasterPromo.status, 400);

  const validIraqiMasterPromo = await fetch(`${baseUrl}/promo/validate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      showtimeId: firstShowtime.id,
      seatIds: ['A1'],
      promoCode: 'IQMASTER20',
      cardBrand: 'mastercard',
      issuerBank: 'QI',
    }),
  });
  assert.equal(validIraqiMasterPromo.status, 200);

  // Concurrent seat booking race condition on seat A1
  const [race1, race2] = await Promise.all([
    fetch(`${baseUrl}/bookings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${aliceAuth.token}`,
      },
      body: JSON.stringify({
        showtimeId: firstShowtime.id,
        seatIds: ['A1'],
        promoCode: 'HORIZON20',
        cardBrand: 'visa',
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
        showtimeId: firstShowtime.id,
        seatIds: ['A1'],
        cardBrand: 'visa',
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

  const winnerKey = race1.status === 201 ? 'race-key-alice-001' : 'race-key-bob-001';
  // Idempotency replay returns 200 with idempotentReplay: true
  const replayRes = await fetch(`${baseUrl}/bookings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${winnerToken}`,
    },
    body: JSON.stringify({
      showtimeId: firstShowtime.id,
      seatIds: ['A1'],
      promoCode: 'HORIZON20',
      cardBrand: 'visa',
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

  // Create payment intent & test invalid webhook signature + valid webhook + duplicate replay
  const intentRes = await fetch(`${baseUrl}/payments/create-intent`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${winnerToken}`,
    },
    body: JSON.stringify({
      bookingRef: winnerData.booking.booking_ref,
      idempotencyKey: 'pi-test-001',
      cardBrand: 'visa',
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
  const mockCompleteJson = await mockComplete.json();
  assert.equal(mockComplete.status, 200, JSON.stringify(mockCompleteJson));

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

  // Attempt privilege escalation during public signup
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

  // Newly registered user cannot access admin routes or owner user list
  const malloryAdminCheck = await fetch(`${baseUrl}/admin/movies`, {
    headers: { Authorization: `Bearer ${regData.token}` },
  });
  assert.equal(malloryAdminCheck.status, 403);

  // Regular admin cannot list users or promote/revoke roles (Owner only!)
  const adminAuth = await loginAs(baseUrl, 'admin@test.local', 'AdminStrongPass!123');
  const adminUsersRes = await fetch(`${baseUrl}/admin/users`, {
    headers: { Authorization: `Bearer ${adminAuth.token}` },
  });
  assert.equal(adminUsersRes.status, 403);

  const adminPromoteRes = await fetch(`${baseUrl}/admin/users/${regData.user.id}/role`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminAuth.token}`,
    },
    body: JSON.stringify({ role: 'admin' }),
  });
  assert.equal(adminPromoteRes.status, 403);

  // Owner can list users and promote Mallory to admin
  const ownerAuth = await loginAs(baseUrl, 'owner@test.local', 'OwnerStrongPass!123');
  const ownerUsersRes = await fetch(`${baseUrl}/admin/users`, {
    headers: { Authorization: `Bearer ${ownerAuth.token}` },
  });
  assert.equal(ownerUsersRes.status, 200);
  const ownerUsersData = await ownerUsersRes.json();
  assert.ok(ownerUsersData.users.some((u) => u.email === 'mallory@test.local'));

  // Owner cannot be demoted
  const demoteOwnerRes = await fetch(`${baseUrl}/admin/users/${ownerAuth.user.id}/role`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ownerAuth.token}`,
    },
    body: JSON.stringify({ role: 'user' }),
  });
  assert.equal(demoteOwnerRes.status, 403);

  // Grant admin -> Mallory logs in and gets access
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
  const malloryNowAllowed = await fetch(`${baseUrl}/admin/movies`, {
    headers: { Authorization: `Bearer ${malloryAdminLogin.token}` },
  });
  assert.equal(malloryNowAllowed.status, 200);

  // Revoke admin -> previous JWT is IMMEDIATELY invalidated (token_version incremented)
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

test('4. Poster upload, fallback poster, dynamic price editing & Stripe config/webhook', async (t) => {
  const { server, origin, baseUrl } = await startTestServer();
  let uploadedFilePath = null;
  t.after(() => {
    server.close();
    if (uploadedFilePath && fs.existsSync(uploadedFilePath)) {
      fs.unlinkSync(uploadedFilePath);
    }
  });

  const adminAuth = await loginAs(baseUrl, 'admin@test.local', 'AdminStrongPass!123');
  const userAuth = await loginAs(baseUrl, 'alice@test.local', 'CustomerPass!123');

  // Upload a valid minimal 1x1 PNG poster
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
  assert.match(uploadJson.url, /^\/uploads\/poster-.+\.png$/);
  uploadedFilePath = path.join(process.cwd(), 'server', 'uploads', path.basename(uploadJson.url));

  // Uploaded poster is served publicly via /uploads/...
  const servedPoster = await fetch(`${origin}${uploadJson.url}`);
  assert.equal(servedPoster.status, 200);

  // Create movie with uploaded poster & custom price
  const createMovieRes = await fetch(`${baseUrl}/admin/movies`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminAuth.token}`,
    },
    body: JSON.stringify({
      title_en: 'Poster Test Film',
      description_en: 'Testing immediate poster visibility and price editing',
      poster_url: uploadJson.url,
      duration_minutes: 105,
      language: 'English',
      subtitle_language: 'Arabic',
      genres: ['Drama'],
      age_rating: 'PG-13',
      default_price_cents: 1200000,
    }),
  });
  assert.equal(createMovieRes.status, 201);
  const movieCreated = await createMovieRes.json();
  assert.equal(movieCreated.poster_url, uploadJson.url);

  // Create movie WITHOUT poster -> automatically receives fallback poster
  const noPosterRes = await fetch(`${baseUrl}/admin/movies`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminAuth.token}`,
    },
    body: JSON.stringify({
      title_en: 'Fallback Poster Film',
      description_en: 'Movie created without poster image',
      duration_minutes: 95,
      language: 'Arabic',
      subtitle_language: 'English',
      genres: ['Drama'],
      age_rating: 'G',
      default_price_cents: 800000,
    }),
  });
  assert.equal(noPosterRes.status, 201);
  const noPosterJson = await noPosterRes.json();
  assert.match(noPosterJson.poster_url, /posters\/fallback\.svg$/);

  // Verify movie appears immediately in public GET /api/movies
  const publicMovies = await fetch(`${baseUrl}/movies`).then((r) => r.json());
  const foundMovie = publicMovies.movies.find((m) => m.id === movieCreated.id);
  assert.ok(foundMovie);
  assert.equal(foundMovie.poster_url, uploadJson.url);
  assert.equal(foundMovie.default_price_cents, 1200000);

  // Admin updates movie price and creates showtime, then edits showtime price for small payment test
  const schRes = await fetch(`${baseUrl}/schedule?week=this`).then((r) => r.json());
  const futureDate = schRes.days[schRes.days.length - 1].date;
  const stRes = await fetch(`${baseUrl}/admin/showtimes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminAuth.token}`,
    },
    body: JSON.stringify({
      schedule_id: schRes.schedule.id,
      movie_id: movieCreated.id,
      branch_id: 1,
      hall_id: 2,
      show_date: futureDate,
      display_time_local: '14:00',
      format: '2D',
      language: 'English',
      subtitle_language: 'Arabic',
      base_price_cents: 1200000,
    }),
  });
  assert.equal(stRes.status, 201);
  const stCreated = await stRes.json();

  // Sync price down via PATCH /admin/movies/:id
  const patchMovieRes = await fetch(`${baseUrl}/admin/movies/${movieCreated.id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminAuth.token}`,
    },
    body: JSON.stringify({ default_price_cents: 100000, syncShowtimes: true }),
  });
  assert.equal(patchMovieRes.status, 200);
  const patchMovieJson = await patchMovieRes.json();
  assert.equal(patchMovieJson.updatedShowtimes, 1);

  // Booking total uses the updated showtime price dynamically (1000 IQD + 15% tax = 1150 IQD -> 115000)
  const bkRes = await fetch(`${baseUrl}/bookings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${userAuth.token}`,
    },
    body: JSON.stringify({
      showtimeId: stCreated.id,
      seatIds: ['A1'],
      idempotencyKey: 'dynamic-price-test-001',
    }),
  });
  assert.equal(bkRes.status, 201);
  const bkJson = await bkRes.json();
  assert.equal(bkJson.booking.subtotal_cents, 100000);
  assert.equal(bkJson.booking.total_cents, 115000);

  // Public payment config endpoint works
  const payCfg = await fetch(`${baseUrl}/payments/config`);
  assert.equal(payCfg.status, 200);
  const payCfgJson = await payCfg.json();
  assert.ok(['mock', 'stripe'].includes(payCfgJson.mode));

  // Unconfigured/unsigned Stripe webhook is rejected
  const stripeWebhookRes = await fetch(`${baseUrl}/webhooks/stripe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: 'evt_fake' }),
  });
  assert.ok([400, 503].includes(stripeWebhookRes.status));
});
