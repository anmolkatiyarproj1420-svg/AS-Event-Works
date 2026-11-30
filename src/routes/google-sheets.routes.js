import { Router } from 'express';
import {
  getGoogleDriveSessionId,
  requireGoogleDriveSession,
  requireGoogleSheetsAdmin
} from '../middleware/google-sheets-auth.js';
import { hasGoogleDriveSession } from '../services/google-drive.service.js';
import {
  getSheetHeaderInfo,
  getSpreadsheetMetadata,
  readSheetRecords,
  appendSheetRecord,
  updateSheetRecord,
  GoogleSheetsServiceError
} from '../services/google-sheets.service.js';

const router = Router();

function parseInteger(value, defaultValue) {
  if (value === undefined) return defaultValue;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return NaN;
  return Number(value);
}

router.use(requireGoogleSheetsAdmin);

router.get('/status', async (request, response, next) => {
  const sessionId = getGoogleDriveSessionId(request);
  if (!hasGoogleDriveSession(sessionId)) {
    response.json({
      success: true,
      provider: 'google_sheets',
      data: { oauthConnected: false, sheetsAccessible: false }
    });
    return;
  }

  try {
    const metadata = await getSpreadsheetMetadata(sessionId);
    response.json({
      success: true,
      provider: 'google_sheets',
      data: {
        oauthConnected: true,
        sheetsAccessible: true,
        spreadsheetTitle: metadata.title,
        availableTabs: metadata.sheets.map(sheet => sheet.title),
        missingTabs: metadata.missingSheets
      }
    });
  } catch (error) {
    if (error instanceof GoogleSheetsServiceError) {
      response.status(error.statusCode).json({
        success: false,
        provider: 'google_sheets',
        data: { oauthConnected: true, sheetsAccessible: false },
        code: error.code,
        error: error.publicMessage
      });
      return;
    }
    next(error);
  }
});

router.use(requireGoogleDriveSession);

router.get('/metadata', async (request, response, next) => {
  try {
    const metadata = await getSpreadsheetMetadata(request.googleDriveSessionId);
    response.json({ success: true, provider: 'google_sheets', data: metadata });
  } catch (error) {
    next(error);
  }
});

router.get('/headers/:sheetName', async (request, response, next) => {
  try {
    const headerInfo = await getSheetHeaderInfo(
      request.googleDriveSessionId,
      request.params.sheetName
    );
    response.json({ success: true, provider: 'google_sheets', data: headerInfo });
  } catch (error) {
    next(error);
  }
});

router.post('/:sheetName', async (request, response, next) => {
  try {
    const result = await appendSheetRecord(
      request.googleDriveSessionId,
      request.params.sheetName,
      request.body,
      { idempotencyKey: request.get('idempotency-key') }
    );
    response.status(201).json({ success: true, provider: 'google_sheets', data: result });
  } catch (error) {
    next(error);
  }
});

router.get('/:sheetName', async (request, response, next) => {
  const limit = parseInteger(request.query.limit, 100);
  const offset = parseInteger(request.query.offset, 0);
  try {
    const result = await readSheetRecords(
      request.googleDriveSessionId,
      request.params.sheetName,
      { limit, offset }
    );
    response.json({ success: true, provider: 'google_sheets', data: result });
  } catch (error) {
    next(error);
  }
});

router.patch('/:sheetName/:recordId', async (request, response, next) => {
  try {
    const result = await updateSheetRecord(
      request.googleDriveSessionId,
      request.params.sheetName,
      request.params.recordId,
      request.body
    );
    response.json({ success: true, provider: 'google_sheets', data: result });
  } catch (error) {
    next(error);
  }
});

export default router;
