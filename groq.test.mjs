import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { app } from './server.mjs';

test('health reports Groq configuration without exposing credentials', async () => {
  const response = await request(app).get('/api/health').expect(200);
  assert.equal(response.body.groq.provider, 'groq');
  assert.equal(typeof response.body.groq.configured, 'boolean');
  assert.equal(response.body.groq.model, process.env.GROQ_MODEL || 'openai/gpt-oss-20b');
  assert.equal(JSON.stringify(response.body).includes('GROQ_API_KEY'), false);
});

test('Groq test validates empty and missing messages', async () => {
  const empty = await request(app)
    .post('/api/ai/groq-test')
    .send({ message: '  ' })
    .expect(400);
  assert.equal(empty.body.provider, 'groq');
  assert.equal(empty.body.code, 'INVALID_MESSAGE');

  const missing = await request(app)
    .post('/api/ai/groq-test')
    .send({})
    .expect(400);
  assert.equal(missing.body.provider, 'groq');
  assert.equal(missing.body.code, 'INVALID_MESSAGE');

  const oversized = await request(app)
    .post('/api/ai/groq-test')
    .send({ message: 'x'.repeat(2_001) })
    .expect(400);
  assert.equal(oversized.body.code, 'INVALID_MESSAGE');
});

test('Groq test safely reports a missing server key', async () => {
  const savedKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = '';
  try {
    const response = await request(app)
      .post('/api/ai/groq-test')
      .send({ message: 'Suggest a birthday theme for 30 guests within ₹10000.' })
      .expect(503);
    assert.equal(response.body.success, false);
    assert.equal(response.body.provider, 'groq');
    assert.equal(response.body.code, 'GROQ_NOT_CONFIGURED');
    assert.equal(JSON.stringify(response.body).includes('YOUR_GROQ_API_KEY'), false);
  } finally {
    if (savedKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = savedKey;
  }
});
