import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { getGoogleOAuthConfig } from '../config/env.js';
import {
  createGoogleAuthorizationUrl,
  exchangeGoogleAuthorizationCode,
  GoogleOAuthServiceError,
  hasGoogleDriveSession
} from '../services/google-drive.service.js';
import { GOOGLE_DRIVE_SESSION_COOKIE, readCookie } from '../utils/cookies.js';

const router = Router();
const stateCookiePrefix = 'as_event_google_oauth_state_';
const sessionCookieName = GOOGLE_DRIVE_SESSION_COOKIE;
const stateCookiePath = '/api/auth/google';
const sessionCookiePath = '/api';
const stateTtlMs = 10 * 60 * 1000;
const tokenSessionTtlSeconds = 30 * 24 * 60 * 60;
const maxPendingFlows = 1_000;
const pendingFlows = new Map();

function hashState(state) {
  return createHash('sha256').update(state).digest('hex');
}

function isValidStateFormat(state) {
  return typeof state === 'string' && /^[A-Za-z0-9_-]{43}$/.test(state);
}

function getStateCookieName(state) {
  return `${stateCookiePrefix}${hashState(state)}`;
}

function prunePendingFlows() {
  const now = Date.now();
  for (const [stateHash, flow] of pendingFlows) {
    if (flow.expiresAt <= now) pendingFlows.delete(stateHash);
  }
}

function stateMatchesCookie(state, cookieState) {
  if (typeof state !== 'string' || typeof cookieState !== 'string') return false;
  const stateBytes = Buffer.from(state);
  const cookieBytes = Buffer.from(cookieState);
  return stateBytes.length > 0
    && stateBytes.length === cookieBytes.length
    && timingSafeEqual(stateBytes, cookieBytes);
}

function shouldUseSecureCookies() {
  return /^https:\/\//i.test(getGoogleOAuthConfig().redirectUri);
}

function appendCookie(response, name, value, path, maxAge) {
  const attributes = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${path}`,
    `Max-Age=${maxAge}`,
    'HttpOnly',
    'SameSite=Lax'
  ];
  if (shouldUseSecureCookies()) attributes.push('Secure');
  response.append('Set-Cookie', attributes.join('; '));
}

function clearCookie(response, name, path) {
  const attributes = [
    `${name}=`,
    `Path=${path}`,
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    'HttpOnly',
    'SameSite=Lax'
  ];
  if (shouldUseSecureCookies()) attributes.push('Secure');
  response.append('Set-Cookie', attributes.join('; '));
}

router.get('/', (request, response, next) => {
  try {
    if (!getGoogleOAuthConfig().configured) {
      throw new GoogleOAuthServiceError(
        503,
        'GOOGLE_OAUTH_NOT_CONFIGURED',
        'Google Drive OAuth is not configured on the server.'
      );
    }

    prunePendingFlows();
    if (pendingFlows.size >= maxPendingFlows) {
      throw new GoogleOAuthServiceError(
        503,
        'GOOGLE_OAUTH_BUSY',
        'Google authorization is temporarily unavailable. Please try again shortly.'
      );
    }

    const state = randomBytes(32).toString('base64url');
    const existingSessionId = readCookie(request, sessionCookieName);
    const sessionId = hasGoogleDriveSession(existingSessionId)
      ? existingSessionId
      : randomBytes(32).toString('base64url');
    const authorizationUrl = createGoogleAuthorizationUrl(state, {
      forceConsent: request.query.forceConsent === '1'
    });
    pendingFlows.set(hashState(state), {
      sessionId,
      expiresAt: Date.now() + stateTtlMs
    });
    appendCookie(
      response,
      getStateCookieName(state),
      state,
      stateCookiePath,
      stateTtlMs / 1000
    );
    response.redirect(302, authorizationUrl);
  } catch (error) {
    next(error);
  }
});

router.get('/callback', async (request, response, next) => {
  const state = request.query.state;
  const cookieName = isValidStateFormat(state) ? getStateCookieName(state) : null;
  const cookieState = cookieName ? readCookie(request, cookieName) : null;
  const stateCookieIsValid = stateMatchesCookie(state, cookieState);
  const stateHash = stateCookieIsValid ? hashState(state) : '';
  const flow = stateHash ? pendingFlows.get(stateHash) : undefined;

  if (cookieName) clearCookie(response, cookieName, stateCookiePath);

  if (!flow || flow.expiresAt <= Date.now()) {
    if (stateHash) pendingFlows.delete(stateHash);
    response.status(400).json({
      success: false,
      code: 'GOOGLE_OAUTH_INVALID_STATE',
      error: 'Google authorization could not be verified. Start the connection again.'
    });
    return;
  }
  pendingFlows.delete(stateHash);

  if (typeof request.query.error === 'string' && request.query.error) {
    response.status(403).json({
      success: false,
      code: 'GOOGLE_OAUTH_DENIED',
      error: 'Google Drive access was not approved.'
    });
    return;
  }

  const code = request.query.code;
  if (typeof code !== 'string' || !code.trim() || code.length > 4_096) {
    response.status(400).json({
      success: false,
      code: 'GOOGLE_OAUTH_MISSING_CODE',
      error: 'Google authorization did not return a valid code.'
    });
    return;
  }

  try {
    await exchangeGoogleAuthorizationCode(code, flow.sessionId);
    appendCookie(
      response,
      sessionCookieName,
      flow.sessionId,
      sessionCookiePath,
      tokenSessionTtlSeconds
    );
    response.json({ success: true, provider: 'google_drive', connected: true });
  } catch (error) {
    next(error);
  }
});

router.get('/status', (request, response) => {
  const config = getGoogleOAuthConfig();
  response.json({
    success: true,
    provider: 'google_drive',
    configured: config.configured,
    connected: hasGoogleDriveSession(readCookie(request, sessionCookieName))
  });
});

export default router;
