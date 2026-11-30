import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { google } from 'googleapis';
import { app } from './server.mjs';

const callbackUri = 'http://127.0.0.1:5000/api/auth/google/callback';
const stateCookiePrefix = 'as_event_google_oauth_state_';

function saveGoogleEnvironment() {
  return {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    redirectUri: process.env.GOOGLE_REDIRECT_URI
  };
}

function setGoogleEnvironment() {
  process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
  process.env.GOOGLE_CLIENT_SECRET = 'test-google-client-secret';
  process.env.GOOGLE_REDIRECT_URI = callbackUri;
}

function restoreGoogleEnvironment(saved) {
  if (saved.clientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
  else process.env.GOOGLE_CLIENT_ID = saved.clientId;
  if (saved.clientSecret === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
  else process.env.GOOGLE_CLIENT_SECRET = saved.clientSecret;
  if (saved.redirectUri === undefined) delete process.env.GOOGLE_REDIRECT_URI;
  else process.env.GOOGLE_REDIRECT_URI = saved.redirectUri;
}

function stateCookie(response) {
  const cookies = response.headers['set-cookie'] || [];
  const cookie = cookies.find(value => value.startsWith(stateCookiePrefix));
  return cookie?.split(';', 1)[0];
}

async function beginFlow() {
  const response = await request(app).get('/api/auth/google').expect(302);
  const stateCookieValue = stateCookie(response);
  assert.ok(stateCookieValue);
  return {
    state: new URL(response.headers.location).searchParams.get('state'),
    cookie: stateCookieValue
  };
}

test('callback rejects missing state', async () => {
  const saved = saveGoogleEnvironment();
  setGoogleEnvironment();
  try {
    const response = await request(app)
      .get('/api/auth/google/callback')
      .expect(400);
    assert.equal(response.body.code, 'GOOGLE_OAUTH_INVALID_STATE');
  } finally {
    restoreGoogleEnvironment(saved);
  }
});

test('callback rejects expired state', async () => {
  const saved = saveGoogleEnvironment();
  const originalNow = Date.now;
  let now = originalNow();
  setGoogleEnvironment();
  Date.now = () => now;

  try {
    const flow = await beginFlow();
    now += 10 * 60 * 1000 + 1;
    const response = await request(app)
      .get('/api/auth/google/callback')
      .query({ code: 'test-code', state: flow.state })
      .set('Cookie', flow.cookie)
      .expect(400);
    assert.equal(response.body.code, 'GOOGLE_OAUTH_INVALID_STATE');
  } finally {
    Date.now = originalNow;
    restoreGoogleEnvironment(saved);
  }
});

test('callback rejects reused state after a successful exchange', async () => {
  const saved = saveGoogleEnvironment();
  const oauthPrototype = google.auth.OAuth2.prototype;
  const originalGetToken = oauthPrototype.getToken;
  setGoogleEnvironment();
  oauthPrototype.getToken = async () => ({
    tokens: { access_token: 'test-access-token' }
  });

  try {
    const flow = await beginFlow();
    const callback = () => request(app)
      .get('/api/auth/google/callback')
      .query({ code: 'test-code', state: flow.state })
      .set('Cookie', flow.cookie);

    await callback().expect(200);
    const replay = await callback().expect(400);
    assert.equal(replay.body.code, 'GOOGLE_OAUTH_INVALID_STATE');
  } finally {
    oauthPrototype.getToken = originalGetToken;
    restoreGoogleEnvironment(saved);
  }
});

test('parallel tabs keep independent state cookies', async () => {
  const saved = saveGoogleEnvironment();
  const oauthPrototype = google.auth.OAuth2.prototype;
  const originalGetToken = oauthPrototype.getToken;
  setGoogleEnvironment();
  oauthPrototype.getToken = async () => ({
    tokens: { access_token: 'test-access-token' }
  });

  try {
    const first = await beginFlow();
    const second = await beginFlow();
    const cookies = `${first.cookie}; ${second.cookie}`;

    const firstCallback = await request(app)
      .get('/api/auth/google/callback')
      .query({ code: 'test-code', state: first.state })
      .set('Cookie', cookies)
      .expect(200);
    const secondCallback = await request(app)
      .get('/api/auth/google/callback')
      .query({ code: 'test-code', state: second.state })
      .set('Cookie', cookies)
      .expect(200);

    assert.equal(firstCallback.body.connected, true);
    assert.equal(secondCallback.body.connected, true);
  } finally {
    oauthPrototype.getToken = originalGetToken;
    restoreGoogleEnvironment(saved);
  }
});
