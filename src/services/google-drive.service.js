import { google } from 'googleapis';
import { getGoogleOAuthConfig } from '../config/env.js';

export const GOOGLE_DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const GOOGLE_SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets';

const TOKEN_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_TOKEN_SESSIONS = 1_000;
const tokenSessions = new Map();

export class GoogleOAuthServiceError extends Error {
  constructor(statusCode, code, publicMessage) {
    super(publicMessage);
    this.name = 'GoogleOAuthServiceError';
    this.provider = 'google_drive';
    this.statusCode = statusCode;
    this.code = code;
    this.publicMessage = publicMessage;
  }
}

function createOAuthClient() {
  const config = getGoogleOAuthConfig();
  if (!config.configured) {
    throw new GoogleOAuthServiceError(
      503,
      'GOOGLE_OAUTH_NOT_CONFIGURED',
      'Google Drive OAuth is not configured on the server.'
    );
  }

  return new google.auth.OAuth2(
    config.clientId,
    config.clientSecret,
    config.redirectUri
  );
}

function pruneExpiredTokenSessions() {
  const now = Date.now();
  for (const [sessionId, session] of tokenSessions) {
    if (session.expiresAt <= now) tokenSessions.delete(sessionId);
  }
}

export function createGoogleAuthorizationUrl(state, { forceConsent = false } = {}) {
  const options = {
    access_type: 'offline',
    include_granted_scopes: true,
    scope: [GOOGLE_DRIVE_FILE_SCOPE, GOOGLE_SHEETS_SCOPE],
    state
  };
  if (forceConsent) options.prompt = 'consent';
  return createOAuthClient().generateAuthUrl(options);
}

export async function exchangeGoogleAuthorizationCode(code, sessionId) {
  const oauthClient = createOAuthClient();

  try {
    const { tokens } = await oauthClient.getToken(code);
    if (!tokens?.access_token) {
      throw new GoogleOAuthServiceError(
        502,
        'GOOGLE_TOKEN_EXCHANGE_FAILED',
        'Google did not return valid authorization credentials.'
      );
    }

    const previousCredentials = tokenSessions.get(sessionId)?.credentials || {};
    const credentials = { ...previousCredentials, ...tokens };
    if (!tokens.refresh_token && previousCredentials.refresh_token) {
      credentials.refresh_token = previousCredentials.refresh_token;
    }

    pruneExpiredTokenSessions();
    if (!tokenSessions.has(sessionId) && tokenSessions.size >= MAX_TOKEN_SESSIONS) {
      throw new GoogleOAuthServiceError(
        503,
        'GOOGLE_TOKEN_STORE_FULL',
        'Google Drive connections are temporarily unavailable.'
      );
    }

    tokenSessions.set(sessionId, {
      credentials,
      expiresAt: Date.now() + TOKEN_SESSION_TTL_MS
    });
  } catch (error) {
    if (error instanceof GoogleOAuthServiceError) throw error;

    const providerStatus = Number(error?.response?.status);
    if (providerStatus === 429) {
      throw new GoogleOAuthServiceError(
        503,
        'GOOGLE_OAUTH_RATE_LIMITED',
        'Google authorization is temporarily rate-limited. Please try again shortly.'
      );
    }

    throw new GoogleOAuthServiceError(
      502,
      'GOOGLE_TOKEN_EXCHANGE_FAILED',
      'Google authorization could not be completed. Please try again.'
    );
  }
}

export function hasGoogleDriveSession(sessionId) {
  if (typeof sessionId !== 'string' || !sessionId) return false;
  const session = tokenSessions.get(sessionId);
  if (!session) return false;
  if (session.expiresAt <= Date.now()) {
    tokenSessions.delete(sessionId);
    return false;
  }
  return true;
}

export function getGoogleOAuthClient(sessionId) {
  if (!hasGoogleDriveSession(sessionId)) {
    throw new GoogleOAuthServiceError(
      401,
      'GOOGLE_DRIVE_NOT_CONNECTED',
      'Connect a Google Drive account before using Drive features.'
    );
  }

  const oauthClient = createOAuthClient();
  const session = tokenSessions.get(sessionId);
  oauthClient.setCredentials({ ...session.credentials });
  oauthClient.on('tokens', refreshedTokens => {
    const currentSession = tokenSessions.get(sessionId);
    if (!currentSession) return;

    currentSession.credentials = {
      ...currentSession.credentials,
      ...refreshedTokens
    };
    currentSession.expiresAt = Date.now() + TOKEN_SESSION_TTL_MS;
  });

  return oauthClient;
}

export function getGoogleDriveClient(sessionId) {
  const oauthClient = getGoogleOAuthClient(sessionId);
  return google.drive({ version: 'v3', auth: oauthClient });
}
