import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { google } from 'googleapis';
import { app } from './server.mjs';
import {
  getGoogleOAuthClient,
  GOOGLE_DRIVE_FILE_SCOPE,
  GOOGLE_SHEETS_SCOPE
} from './src/services/google-drive.service.js';

const callbackUri = 'http://127.0.0.1:5000/api/auth/google/callback';
const stateCookiePrefix = 'as_event_google_oauth_state_';
const sessionCookieName = 'as_event_google_drive_session';

function saveEnvironment() {
  return {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    redirectUri: process.env.GOOGLE_REDIRECT_URI
  };
}

function restoreEnvironment(saved) {
  if (saved.clientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
  else process.env.GOOGLE_CLIENT_ID = saved.clientId;
  if (saved.clientSecret === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
  else process.env.GOOGLE_CLIENT_SECRET = saved.clientSecret;
  if (saved.redirectUri === undefined) delete process.env.GOOGLE_REDIRECT_URI;
  else process.env.GOOGLE_REDIRECT_URI = saved.redirectUri;
}

function getCookie(response, prefix) {
  const cookies = response.headers['set-cookie'] || [];
  const cookie = cookies.find(value => value.startsWith(prefix));
  return cookie?.split(';', 1)[0];
}

function getCookieValue(cookie) {
  return decodeURIComponent(cookie.slice(cookie.indexOf('=') + 1));
}

test('OAuth can force consent for the new Sheets permission and preserves Drive refresh tokens', async () => {
  const saved = saveEnvironment();
  const oauthPrototype = google.auth.OAuth2.prototype;
  const originalGetToken = oauthPrototype.getToken;
  process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
  process.env.GOOGLE_CLIENT_SECRET = 'test-google-client-secret';
  process.env.GOOGLE_REDIRECT_URI = callbackUri;

  try {
    oauthPrototype.getToken = async () => ({
      tokens: {
        access_token: 'test-drive-access-token',
        refresh_token: 'test-drive-refresh-token',
        expiry_date: Date.now() + 60_000
      }
    });

    const firstStart = await request(app)
      .get('/api/auth/google')
      .expect(302);
    const firstUrl = new URL(firstStart.headers.location);
    const firstStateCookie = getCookie(firstStart, stateCookiePrefix);
    const firstState = firstUrl.searchParams.get('state');
    const firstCallback = await request(app)
      .get('/api/auth/google/callback')
      .query({ state: firstState, code: 'test-first-code' })
      .set('Cookie', firstStateCookie)
      .expect(200);
    const sessionCookie = getCookie(firstCallback, `${sessionCookieName}=`);
    const callbackSession = await request(app)
      .get('/api/auth/google/status')
      .set('Cookie', sessionCookie)
      .expect(200);
    assert.equal(callbackSession.body.connected, true);

    oauthPrototype.getToken = async () => ({
      tokens: {
        access_token: 'test-sheets-access-token',
        expiry_date: Date.now() + 60_000
      }
    });
    const secondStart = await request(app)
      .get('/api/auth/google?forceConsent=1')
      .set('Cookie', sessionCookie)
      .expect(302);
    const secondUrl = new URL(secondStart.headers.location);
    const requestedScopes = secondUrl.searchParams.get('scope').split(' ');
    const secondStateCookie = getCookie(secondStart, stateCookiePrefix);

    assert.deepEqual(requestedScopes.sort(), [GOOGLE_DRIVE_FILE_SCOPE, GOOGLE_SHEETS_SCOPE].sort());
    assert.equal(secondUrl.searchParams.get('include_granted_scopes'), 'true');
    assert.equal(secondUrl.searchParams.get('access_type'), 'offline');
    assert.equal(secondUrl.searchParams.get('prompt'), 'consent');

    const secondState = secondUrl.searchParams.get('state');
    const secondCallback = await request(app)
      .get('/api/auth/google/callback')
      .query({ state: secondState, code: 'test-second-code' })
      .set('Cookie', `${sessionCookie}; ${secondStateCookie}`)
      .expect(200);
    assert.equal(secondCallback.body.connected, true);

    const sessionId = getCookieValue(sessionCookie);
    assert.equal(
      getGoogleOAuthClient(sessionId).credentials.refresh_token,
      'test-drive-refresh-token'
    );
  } finally {
    oauthPrototype.getToken = originalGetToken;
    restoreEnvironment(saved);
  }
});
