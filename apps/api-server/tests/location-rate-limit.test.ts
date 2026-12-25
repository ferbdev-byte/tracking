import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import express from 'express';
import jwt from 'jsonwebtoken';
import { createApiRateLimiter, LOCATION_BATCH_LIMIT } from '../src/middleware/apiSecurity';

// B239: live location uploads have their own per-user budget, so a phone an admin is watching cannot use up the shared
// budget that attendance and check-ins need, and the shared budget running out never stops location uploads.
// No database: a bare express app with the production limiter in front of two dummy routes.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret_location_rate_limit_0123456789';
const token = (userId: string) => `Bearer ${jwt.sign({ userId }, process.env.JWT_SECRET as string, { algorithm: 'HS256' })}`;

(async () => {
  const app = express();
  app.use('/api/v1', createApiRateLimiter(5)); // shared budget shrunk to 5 so the test is short
  app.post('/api/v1/location/batch', (_req, res) => { res.status(201).json({ success: true }); });
  app.use('/api/v1', (_req, res) => { res.status(200).json({ ok: true }); });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${(server.address() as any).port}/api/v1`;
  const call = (path: string, user: string, method = 'GET') => fetch(`${base}${path}`, { method, headers: { authorization: token(user) } }).then((r) => r.status);
  try {
    // 1. A watched phone for 15 minutes stays well inside the location budget (gap read from the app's own constant).
    const gap = Number(/LIVE_UPLOAD_GAP_MS = (\d+)/.exec(readFileSync(join(__dirname, '../../mobile/src/services/LiveViewer.ts'), 'utf8'))?.[1]);
    assert.ok(gap >= 2000 && gap <= 3000, `app upload gap while watched is ${gap} ms`);
    const perWindow = Math.ceil((15 * 60 * 1000) / gap);
    assert.ok(perWindow * 2 <= LOCATION_BATCH_LIMIT, `${perWindow} uploads per 15 min leave room for offline catch-up under ${LOCATION_BATCH_LIMIT}`);
    const statuses: number[] = [];
    for (let i = 0; i < perWindow; i++) statuses.push(await call('/location/batch', 'phone-a', 'POST'));
    assert.deepEqual([...new Set(statuses)], [201], 'every live upload of a 15-minute watch is accepted');
    console.log(`PASS 1: ${perWindow} live uploads in 15 min accepted (limit ${LOCATION_BATCH_LIMIT})`);

    // 2. They did not touch the shared budget: attendance, check-ins and screens still have all of it.
    for (let i = 0; i < 5; i++) assert.equal(await call(i % 2 ? '/attendance/batch' : '/tasks', 'phone-a', i % 2 ? 'POST' : 'GET'), 200, `shared call ${i + 1}`);
    assert.equal(await call('/tasks', 'phone-a'), 429, 'the shared budget is still enforced');
    console.log('PASS 2: live uploads are not counted in the shared budget, which still applies to other routes');

    // 3. With the shared budget used up, location uploads keep going; other methods on the path are not exempt.
    assert.equal(await call('/location/batch', 'phone-a', 'POST'), 201);
    assert.equal(await call('/location/batch', 'phone-a', 'GET'), 429, 'only POST /location/batch has the separate budget');
    console.log('PASS 3: a full shared budget does not stop location uploads');

    // 4. The location budget itself ends at its limit, per person.
    let last = 0;
    for (let i = perWindow + 1; i < LOCATION_BATCH_LIMIT; i++) last = await call('/location/batch', 'phone-a', 'POST');
    assert.equal(last, 201, 'request number LOCATION_BATCH_LIMIT is accepted');
    assert.equal(await call('/location/batch', 'phone-a', 'POST'), 429, 'one more is refused');
    assert.equal(await call('/location/batch', 'phone-b', 'POST'), 201, 'another person has a budget of their own');
    console.log('PASS 4: the location budget stops at its limit and is kept per person');
  } finally {
    server.close();
  }
  console.log('PASS: location-rate-limit');
})().catch((error) => { console.error(error); process.exit(1); });
