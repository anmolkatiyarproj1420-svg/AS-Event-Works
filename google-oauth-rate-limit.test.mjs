import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { app } from './server.mjs';

test('Google OAuth endpoints are rate limited', async () => {
  const previousTrustProxy = app.get('trust proxy');
  const statuses = [];
  app.set('trust proxy', 'loopback');
  try {
    for (let index = 0; index < 11; index += 1) {
      const response = await request(app)
        .get('/api/auth/google/status')
        .set('X-Forwarded-For', '198.51.100.10');
      statuses.push(response.status);
    }
  } finally {
    app.set('trust proxy', previousTrustProxy);
  }

  assert.deepEqual(statuses.slice(0, 10), Array(10).fill(200));
  assert.equal(statuses[10], 429);
});
