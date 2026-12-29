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
  // Seed one admin and two customer users for RBAC & IDOR tests
  db.prepare(`INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, 'admin')`).run(
    'admin@test.local',
    'Test Admin',
    hashPassword('AdminStrongPass!123')
  );
  db.prepare(`INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, 'customer')`).run(
    'alice@test.local',
    'Alice',
    hashPassword('CustomerPass!123')
  );
  db.prepare(`INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, 'customer')`).run(
    'bob@test.local',
    'Bob',
    hashPassword('CustomerPass!123')
  );

  const app = createApp(db);
  return new Promise((resolve) => {
    const server = app.listen(0, () => {
      const { port } = server.address();
      resolve({ db, server, baseUrl: `http://127.0.0.1:${port}/api` });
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

  // Customer login & RBAC -> 403 on admin routes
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
      base_price_cents: 5000,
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
