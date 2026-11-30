import { timingSafeEqual } from 'node:crypto';
import { getGoogleSheetsConfig } from '../config/env.js';
import { GoogleSheetsServiceError } from '../services/google-sheets.service.js';
import { hasGoogleDriveSession } from '../services/google-drive.service.js';
import { GOOGLE_DRIVE_SESSION_COOKIE, readCookie } from '../utils/cookies.js';

export { GOOGLE_DRIVE_SESSION_COOKIE };

function isAdminTokenValid(providedToken, expectedToken) {
  const provided = Buffer.from(providedToken);
  const expected = Buffer.from(expectedToken);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

export function requireGoogleSheetsAdmin(request, _response, next) {
  const config = getGoogleSheetsConfig();
  if (!config.spreadsheetIdConfigured) {
    next(new GoogleSheetsServiceError(
      503,
      'GOOGLE_SHEETS_NOT_CONFIGURED',
      'Google Sheets is not configured on the server.'
    ));
    return;
  }
  if (!config.adminTokenConfigured) {
    next(new GoogleSheetsServiceError(
      503,
      'GOOGLE_SHEETS_ADMIN_NOT_CONFIGURED',
      'Google Sheets administrative access is not configured on the server.'
    ));
    return;
  }

  const authorization = request.get('authorization') || '';
  const match = /^Bearer ([^\s]+)$/.exec(authorization);
  if (!match || !isAdminTokenValid(match[1], config.adminToken)) {
    next(new GoogleSheetsServiceError(
      401,
      'GOOGLE_SHEETS_ADMIN_UNAUTHORIZED',
      'Administrative authorization is required.'
    ));
    return;
  }

  next();
}

export function getGoogleDriveSessionId(request) {
  return readCookie(request, GOOGLE_DRIVE_SESSION_COOKIE);
}

export function requireGoogleDriveSession(request, _response, next) {
  const sessionId = getGoogleDriveSessionId(request);
  if (!hasGoogleDriveSession(sessionId)) {
    next(new GoogleSheetsServiceError(
      401,
      'GOOGLE_DRIVE_NOT_CONNECTED',
      'Connect Google Drive before using Google Sheets.'
    ));
    return;
  }

  request.googleDriveSessionId = sessionId;
  next();
}
