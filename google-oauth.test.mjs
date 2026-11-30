import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { google } from 'googleapis';
import { app } from './server.mjs';
import {
  GOOGLE_DRIVE_FILE_SCOPE,
  GOOGLE_SHEETS_SCOPE
} from './src/services/google-drive.service.js';

app.set('trust proxy', 'loopback');
const callbackUri = 'http://127.0.0.1:5000/api/auth/google/callback';
const clientId = 'test-google-client-id.apps.googleusercontent.com';
const clientSecret = 'test-google-client-secret';
const stateCookiePrefix = 'as_event_google_oauth_state_';
let testClientIp = 1;

function fromTestIp(requestBuilder) {
  const ip = `198.51.100.${testClientIp}`;
  testClientIp += 1;
  return requestBuilder.set('X-Forwarded-For', ip);
}

function saveGoogleEnvironment() {
  return {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    redirectUri: process.env.GOOGLE_REDIRECT_URI
  };
}

function setGoogleEnvironment() {
  process.env.GOOGLE_CLIENT_ID = clientId;
  process.env.GOOGLE_CLIENT_SECRET = clientSecret;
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

function saveNodeEnvironment() {
  return process.env.NODE_ENV;
}

function restoreNodeEnvironment(saved) {
  if (saved === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = saved;
}

function cookiePair(response, name) {
  const cookies = response.headers['set-cookie'] || [];
  const cookiePrefix = name.endsWith('_') ? name : `${name}=`;
  const cookie = cookies.find(value => value.startsWith(cookiePrefix));
  return cookie?.split(';', 1)[0];
}

function cookieValue(cookiePairValue) {
  return decodeURIComponent(cookiePairValue.slice(cookiePairValue.indexOf('=') + 1));
}

async function beginOAuthFlow() {
  const response = await fromTestIp(request(app).get('/api/auth/google')).expect(302);
  const stateCookie = cookiePair(response, stateCookiePrefix);
  assert.ok(stateCookie);
  return {
    state: new URL(response.headers.location).searchParams.get('state'),
    stateCookie
  };
}

test('authorization URL uses the configured callback and minimum Drive scope', async () => {
  const saved = saveGoogleEnvironment();
  setGoogleEnvironment();
  try {
    const response = await fromTestIp(request(app).get('/api/auth/google')).expect(302);
    const authorizationUrl = new URL(response.headers.location);
    const stateCookie = cookiePair(response, stateCookiePrefix);

    assert.equal(authorizationUrl.searchParams.get('client_id'), clientId);
    assert.equal(authorizationUrl.searchParams.get('redirect_uri'), callbackUri);
    assert.equal(authorizationUrl.searchParams.get('response_type'), 'code');
    assert.deepEqual(
      authorizationUrl.searchParams.get('scope').split(' ').sort(),
      [GOOGLE_DRIVE_FILE_SCOPE, GOOGLE_SHEETS_SCOPE].sort()
    );
    assert.equal(authorizationUrl.searchParams.get('access_type'), 'offline');
    assert.equal(authorizationUrl.searchParams.get('include_granted_scopes'), 'true');
    assert.equal(authorizationUrl.searchParams.has('prompt'), false);
    assert.equal(authorizationUrl.searchParams.get('state'), cookieValue(stateCookie));
    assert.match(response.headers['set-cookie'].join(';'), /HttpOnly/i);
    assert.match(response.headers['set-cookie'].join(';'), /SameSite=Lax/i);
    assert.match(response.headers['set-cookie'].join(';'), /Path=\/api\/auth\/google/i);
    assert.equal(response.headers.location.includes(clientSecret), false);
  } finally {
    restoreGoogleEnvironment(saved);
  }
});

test('OAuth cookie Secure attribute follows the callback URL scheme', async () => {
  const saved = saveGoogleEnvironment();
  const savedNodeEnvironment = saveNodeEnvironment();
  setGoogleEnvironment();
  process.env.NODE_ENV = 'production';

  try {
    const httpResponse = await fromTestIp(request(app).get('/api/auth/google')).expect(302);
    const httpStateCookie = httpResponse.headers['set-cookie']
      .find(value => value.startsWith(stateCookiePrefix));
    assert.doesNotMatch(
      httpStateCookie,
      /;\s*Secure(?:;|$)/i
    );

    process.env.GOOGLE_REDIRECT_URI = 'https://events.example.test/api/auth/google/callback';
    const httpsResponse = await fromTestIp(request(app).get('/api/auth/google')).expect(302);
    const httpsStateCookie = httpsResponse.headers['set-cookie']
      .find(value => value.startsWith(stateCookiePrefix));
    assert.match(httpsStateCookie, /;\s*Secure(?:;|$)/i);
  } finally {
    restoreNodeEnvironment(savedNodeEnvironment);
    restoreGoogleEnvironment(saved);
  }
});

test('callback rejects invalid state and safely handles Google denial', async () => {
  const saved = saveGoogleEnvironment();
  setGoogleEnvironment();
  try {
    const invalid = await fromTestIp(request(app)
      .get('/api/auth/google/callback')
      .query({ code: 'test-code', state: 'not-the-issued-state' }))
      .expect(400);
    assert.equal(invalid.body.code, 'GOOGLE_OAUTH_INVALID_STATE');

    const flow = await beginOAuthFlow();
    const denied = await fromTestIp(request(app)
      .get('/api/auth/google/callback')
      .query({ error: 'access_denied', state: flow.state })
      .set('Cookie', flow.stateCookie))
      .expect(403);
    assert.equal(denied.body.code, 'GOOGLE_OAUTH_DENIED');
    assert.doesNotMatch(denied.text, /access_denied/);
  } finally {
    restoreGoogleEnvironment(saved);
  }
});

test('callback rejects a valid query state when its matching cookie is missing', async () => {
  const saved = saveGoogleEnvironment();
  setGoogleEnvironment();
  try {
    const flow = await beginOAuthFlow();
    const response = await fromTestIp(request(app)
      .get('/api/auth/google/callback')
      .query({ code: 'test-code', state: flow.state }))
      .expect(400);

    assert.equal(response.body.code, 'GOOGLE_OAUTH_INVALID_STATE');
    assert.match(response.headers['set-cookie'].join(';'), /Path=\/api\/auth\/google/i);
  } finally {
    restoreGoogleEnvironment(saved);
  }
});

test('callback errors are sanitized and OAuth tokens remain server-side', async () => {
  const saved = saveGoogleEnvironment();
  const oauthPrototype = google.auth.OAuth2.prototype;
  const originalGetToken = oauthPrototype.getToken;
  setGoogleEnvironment();

  try {
    const errorFlow = await beginOAuthFlow();
    oauthPrototype.getToken = async () => {
      throw new Error('simulated provider failure with private details');
    };
    const failed = await fromTestIp(request(app)
      .get('/api/auth/google/callback')
      .query({ code: 'test-code', state: errorFlow.state })
      .set('Cookie', errorFlow.stateCookie))
      .expect(502);
    assert.equal(failed.body.code, 'GOOGLE_TOKEN_EXCHANGE_FAILED');
    assert.doesNotMatch(failed.text, /simulated provider failure/);

    const accessToken = 'test-access-token-never-returned';
    const refreshToken = 'test-refresh-token-never-returned';
    oauthPrototype.getToken = async () => ({
      tokens: {
        access_token: accessToken,
        refresh_token: refreshToken,
        expiry_date: Date.now() + 60_000,
        token_type: 'Bearer'
      }
    });

    const flow = await beginOAuthFlow();
    const connected = await fromTestIp(request(app)
      .get('/api/auth/google/callback')
      .query({ code: 'test-code', state: flow.state })
      .set('Cookie', flow.stateCookie))
      .expect(200);
    const sessionCookie = cookiePair(connected, 'as_event_google_drive_session');

    assert.ok(sessionCookie);
    assert.match(connected.headers['set-cookie'].join(';'), /HttpOnly/i);
    assert.equal(connected.body.connected, true);
    assert.doesNotMatch(connected.text, new RegExp(accessToken));
    assert.doesNotMatch(connected.text, new RegExp(refreshToken));

    const status = await fromTestIp(request(app)
      .get('/api/auth/google/status')
      .set('Cookie', sessionCookie))
      .expect(200);
    assert.equal(status.body.connected, true);
    assert.doesNotMatch(status.text, new RegExp(accessToken));
    assert.doesNotMatch(status.text, new RegExp(refreshToken));
  } finally {
    oauthPrototype.getToken = originalGetToken;
    restoreGoogleEnvironment(saved);
  }
});

test('OAuth authorization fails safely when credentials are not configured', async () => {
  const saved = saveGoogleEnvironment();
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  delete process.env.GOOGLE_REDIRECT_URI;
  try {
    const response = await fromTestIp(request(app).get('/api/auth/google')).expect(503);
    assert.equal(response.body.code, 'GOOGLE_OAUTH_NOT_CONFIGURED');
    assert.doesNotMatch(response.text, /YOUR_GOOGLE_CLIENT_SECRET/);
  } finally {
    restoreGoogleEnvironment(saved);
  }
});
