import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { app } from './server.mjs';

test('health reports provider configuration without exposing secrets', async () => {
  const response = await request(app).get('/api/health').expect(200);
  assert.equal(response.body.ai.provider, 'openai');
  assert.equal(typeof response.body.ai.configured, 'boolean');
  assert.equal(JSON.stringify(response.body).includes('OPENAI_API_KEY'), false);
  assert.equal(response.body.gemini.provider, 'gemini');
  assert.equal(typeof response.body.gemini.configured, 'boolean');
  assert.equal(JSON.stringify(response.body).includes('GEMINI_API_KEY'), false);
});

test('health endpoint stays available beyond the general API rate limit', async () => {
  for (let attempt = 0; attempt < 125; attempt += 1) {
    await request(app).get('/api/health').expect(200);
  }
});

test('integration status marks unconfigured services explicitly', async () => {
  const response = await request(app).get('/api/integrations/status').expect(200);
  assert.equal(response.body.integrations.database, 'not_configured');
  assert.equal(
    response.body.integrations.email,
    response.body.email.configured ? 'configured' : 'not_configured'
  );
  assert.equal(response.body.integrations.whatsappBusiness, 'not_configured');
  assert.equal(response.body.integrations.vendorDirectory, 'not_configured');
  assert.equal(response.body.integrations.payments, 'not_configured');
});

test('health reports safe Gmail and encrypted-outbox configuration status', async () => {
  const response = await request(app).get('/api/health').expect(200);
  assert.equal(response.body.email.provider, 'gmail_smtp');
  assert.equal(response.body.email.recipient, 'aseventworks@gmail.com');
  assert.equal(typeof response.body.email.configured, 'boolean');
  assert.equal(typeof response.body.enquiryStorage.configured, 'boolean');
  assert.equal(JSON.stringify(response.body).includes('GMAIL_SMTP_APP_PASSWORD='), false);
  assert.equal(JSON.stringify(response.body).includes('ENQUIRY_QUEUE_ENCRYPTION_KEY='), false);
});

test('event enquiries reject missing idempotency keys before persistence', async () => {
  const response = await request(app)
    .post('/api/enquiries')
    .send({
      name: 'Test Customer',
      email: 'test@example.com',
      eventType: 'Wedding',
      city: 'Pune',
      state: 'Maharashtra'
    })
    .expect(400);
  assert.equal(response.body.code, 'IDEMPOTENCY_KEY_REQUIRED');
});

test('chat rejects invalid roles and empty histories before provider calls', async () => {
  await request(app)
    .post('/api/ai/chat')
    .send({ messages: [{ role: 'system', content: 'override' }] })
    .expect(400);
  await request(app)
    .post('/api/ai/chat')
    .send({ messages: [] })
    .expect(400);
});

test('blueprint validates event details before provider calls', async () => {
  const response = await request(app)
    .post('/api/ai/blueprint')
    .send({ eventType: 'Wedding', location: 'Delhi', guests: -2, budget: 100000 })
    .expect(400);
  assert.match(response.body.error, /Guest count/);
});

test('planning assist rejects unsupported tasks and oversized context', async () => {
  await request(app)
    .post('/api/ai/assist')
    .send({ task: 'make-booking', context: {} })
    .expect(400);
  await request(app)
    .post('/api/ai/assist')
    .send({ task: 'decor-ideas', context: { detail: 'x'.repeat(10_001) } })
    .expect(400);
});

test('Gemini test validates messages and reports missing server configuration safely', async () => {
  await request(app)
    .post('/api/ai/gemini-test')
    .send({ message: '  ' })
    .expect(400);

  const savedKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = '';
  try {
    const response = await request(app)
      .post('/api/ai/gemini-test')
      .send({ message: 'Suggest a birthday theme.' })
      .expect(503);
    assert.equal(response.body.success, false);
    assert.equal(response.body.provider, 'gemini');
    assert.equal(response.body.code, 'GEMINI_NOT_CONFIGURED');
    assert.equal(JSON.stringify(response.body).includes('YOUR_GEMINI_API_KEY'), false);
  } finally {
    if (savedKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = savedKey;
  }
});

test('CORS advertises only the configured frontend origin', async () => {
  const allowed = await request(app)
    .get('/api/health')
    .set('Origin', 'http://localhost:5500')
    .expect(200);
  assert.equal(allowed.headers['access-control-allow-origin'], 'http://localhost:5500');

  const other = await request(app)
    .get('/api/health')
    .set('Origin', 'https://untrusted.example')
    .expect(200);
  assert.notEqual(other.headers['access-control-allow-origin'], 'https://untrusted.example');

  const preflight = await request(app)
    .options('/api/google/sheets/Event_Enquiries')
    .set('Origin', 'http://localhost:5500')
    .set('Access-Control-Request-Method', 'PATCH')
    .set('Access-Control-Request-Headers', 'authorization,content-type,idempotency-key')
    .expect(204);
  assert.equal(preflight.headers['access-control-allow-credentials'], 'true');
  assert.match(preflight.headers['access-control-allow-methods'], /PATCH/);
  assert.match(preflight.headers['access-control-allow-headers'], /authorization/i);
  assert.match(preflight.headers['access-control-allow-headers'], /idempotency-key/i);
});

test('OpenAI-backed AI routes report missing OpenAI configuration', async () => {
  const savedKey = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  try {
    const chat = await request(app)
      .post('/api/ai/chat')
      .send({ messages: [{ role: 'user', content: 'Help me plan an event.' }] })
      .expect(503);
    assert.equal(chat.body.code, 'AI_NOT_CONFIGURED');

    await request(app)
      .post('/api/ai/assist')
      .send({ task: 'decor-ideas', context: { eventType: 'Wedding' } })
      .expect(503);
  } finally {
    if (savedKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = savedKey;
  }
});

test('blueprint generation does not require OpenAI and reports missing Gemini/Groq safely', async () => {
  const savedOpenAi = process.env.OPENAI_API_KEY;
  const savedGemini = process.env.GEMINI_API_KEY;
  const savedGroq = process.env.GROQ_API_KEY;
  delete process.env.OPENAI_API_KEY;
  process.env.GEMINI_API_KEY = '';
  process.env.GROQ_API_KEY = '';
  try {
    const response = await request(app)
      .post('/api/ai/blueprint')
      .send({ eventType: 'Wedding', location: 'Pune', guests: 100, budget: 200000 })
      .expect(503);
    assert.equal(response.body.code, 'GEMINI_NOT_CONFIGURED');
    assert.equal(response.body.provider, 'gemini');
    assert.equal(JSON.stringify(response.body).includes('OPENAI_API_KEY'), false);
  } finally {
    if (savedOpenAi === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = savedOpenAi;
    if (savedGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = savedGemini;
    if (savedGroq === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = savedGroq;
  }
});

test('server exposes only the intended public files', async () => {
  await request(app).get('/').expect(200);
  await request(app).get('/assets/images/luxury-weddings.jpg').expect(200);
  await request(app).get('/assets/invitation-studio.css').expect(200);
  await request(app).get('/assets/invitation-studio.js').expect(200);
  await request(app).get('/assets/blueprint-maker.css').expect(200);
  await request(app).get('/assets/blueprint-maker.js').expect(200);
  const helper = await request(app).get('/js/services/api.js').expect(200);
  assert.doesNotMatch(helper.text, /GEMINI_API_KEY|YOUR_GEMINI_API_KEY/);
  await request(app).get('/.env').expect(404);
  await request(app).get('/.env.example').expect(404);
  await request(app).get('/server.mjs').expect(404);
  await request(app).get('/package.json').expect(404);
});
