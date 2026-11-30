import { createHash, randomUUID } from 'node:crypto';
import { google } from 'googleapis';
import { getGoogleSheetsConfig } from '../config/env.js';
import {
  getGoogleOAuthClient,
  GoogleOAuthServiceError
} from './google-drive.service.js';

const column = (field, header = field, options = {}) => ({ field, header, ...options });
const id = field => column(field, field, { generated: 'id' });
const createdAt = () => column('Created_At', 'Created_At', { generated: 'createdAt' });
const text = (field, options = {}) => column(field, field, { type: 'string', ...options });
const number = (field, options = {}) => column(field, field, { type: 'number', ...options });
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_IDEMPOTENCY_ENTRIES = 5_000;
const idempotencyEntries = new Map();
const pendingIdempotencyRequests = new Map();

export const GOOGLE_SHEETS_SCHEMAS = Object.freeze({
  Event_Enquiries: {
    idField: 'Enquiry_ID',
    requiredFields: ['Customer_Name', 'Phone', 'Event_Type'],
    columns: [
      id('Enquiry_ID'),
      text('Customer_Name', { required: true }),
      text('Phone', { required: true }),
      text('Email'),
      text('Event_Type', { required: true }),
      text('Event_Date'),
      text('City'),
      text('State'),
      number('Guest_Count', { integer: true, min: 1 }),
      number('Budget', { min: 0 }),
      text('Required_Services'),
      text('Special_Requirements'),
      text('Enquiry_Status'),
      createdAt()
    ]
  },
  Event_Budgets: {
    idField: 'Budget_ID',
    requiredFields: ['Event_ID', 'Total_Budget'],
    columns: [
      id('Budget_ID'),
      text('Event_ID', { required: true }),
      text('Blueprint_ID'),
      number('Total_Budget', { required: true, min: 0 }),
      number('Venue_Cost', { min: 0 }),
      number('Decoration_Cost', { min: 0 }),
      number('Catering_Cost', { min: 0 }),
      number('Photography_Cost', { min: 0 }),
      number('Entertainment_Cost', { min: 0 }),
      number('Transport_Cost', { min: 0 }),
      number('Other_Cost', { min: 0 }),
      number('Contingency', { min: 0 }),
      number('Estimated_Per_Guest', { min: 0 }),
      number('Actual_Total', { min: 0 }),
      number('Remaining_Budget'),
      createdAt()
    ]
  },
  Guest_Lists: {
    idField: 'Guest_ID',
    requiredFields: ['Event_ID', 'Guest_Name'],
    columns: [
      id('Guest_ID'),
      text('Event_ID', { required: true }),
      text('Guest_Name', { required: true }),
      text('Phone'),
      text('Email'),
      text('Guest_Category'),
      text('Plus_One'),
      text('RSVP_Status'),
      text('Meal_Preference'),
      text('Invitation_Status'),
      text('Check_In_Status'),
      text('Notes')
    ]
  },
  Vendor_Directory: {
    idField: 'Vendor_ID',
    requiredFields: ['Business_Name', 'Service_Category', 'City'],
    columns: [
      id('Vendor_ID'),
      text('Business_Name', { required: true }),
      text('Contact_Person'),
      text('Phone'),
      text('Email'),
      text('Service_Category', { required: true }),
      text('Sub_Category'),
      text('City', { required: true }),
      text('State'),
      text('Coverage_Areas'),
      number('Starting_Price', { min: 0 }),
      text('Price_Unit'),
      text('Portfolio_Link'),
      text('Verification_Status'),
      text('Vendor_Status'),
      number('Rating', { min: 0, max: 5 }),
      createdAt()
    ]
  },
  Event_Tasks: {
    idField: 'Task_ID',
    requiredFields: ['Event_ID', 'Task_Name'],
    columns: [
      id('Task_ID'),
      text('Event_ID', { required: true }),
      text('Task_Name', { required: true }),
      text('Task_Category'),
      text('Assigned_To'),
      text('Start_Date'),
      text('Due_Date'),
      text('Priority'),
      text('Task_Status'),
      text('Dependencies'),
      text('Notes'),
      text('Completed_At')
    ]
  },
  Invitation_Records: {
    idField: 'Invitation_ID',
    requiredFields: ['Event_ID', 'Guest_ID', 'Recipient_Name'],
    columns: [
      id('Invitation_ID'),
      text('Event_ID', { required: true }),
      text('Guest_ID', { required: true }),
      text('Template_ID'),
      text('Design_Name'),
      text('Recipient_Name', { required: true }),
      text('Recipient_Phone'),
      text('Personalized_Message'),
      text('Asset_URL'),
      text('Export_Format'),
      text('Delivery_Channel'),
      text('Delivery_Status'),
      createdAt()
    ]
  },
  Booking_Records: {
    idField: 'Booking_ID',
    requiredFields: ['Enquiry_ID', 'Customer_Name', 'Phone', 'Event_Type'],
    columns: [
      id('Booking_ID'),
      text('Enquiry_ID', { required: true }),
      text('Event_ID'),
      text('Customer_Name', { required: true }),
      text('Phone', { required: true }),
      text('Event_Type', { required: true }),
      text('Event_Date'),
      text('Event_Location'),
      text('Selected_Package'),
      number('Agreed_Amount', { min: 0 }),
      number('Advance_Amount', { min: 0 }),
      text('Booking_Status'),
      text('Confirmation_Date'),
      text('Cancellation_Reason'),
      createdAt()
    ]
  },
  Payment_Records: {
    idField: 'Payment_ID',
    requiredFields: ['Booking_ID', 'Payment_Type', 'Payment_Amount'],
    columns: [
      id('Payment_ID'),
      text('Booking_ID', { required: true }),
      text('Event_ID'),
      text('Customer_Name'),
      text('Payment_Type', { required: true }),
      number('Payment_Amount', { required: true, min: 0 }),
      text('Payment_Method'),
      text('Transaction_Reference'),
      text('Payment_Date'),
      text('Payment_Status'),
      number('Refund_Amount', { min: 0 }),
      text('Refund_Status'),
      text('Notes'),
      createdAt()
    ]
  },
  Event_Expenses: {
    idField: 'Expense_ID',
    requiredFields: ['Event_ID', 'Expense_Category', 'Expense_Description'],
    columns: [
      id('Expense_ID'),
      text('Event_ID', { required: true }),
      text('Booking_ID'),
      text('Expense_Category', { required: true }),
      text('Expense_Description', { required: true }),
      text('Vendor_ID'),
      text('Vendor_Name'),
      number('Estimated_Amount', { min: 0 }),
      number('Actual_Amount', { min: 0 }),
      text('Payment_Status'),
      text('Expense_Date'),
      text('Receipt_URL'),
      text('Notes'),
      createdAt()
    ]
  },
  Vendor_Quotes: {
    idField: 'Quote_ID',
    requiredFields: ['Event_ID', 'Vendor_ID', 'Vendor_Name', 'Service_Category', 'Quoted_Amount'],
    columns: [
      id('Quote_ID'),
      text('Event_ID', { required: true }),
      text('Vendor_ID', { required: true }),
      text('Vendor_Name', { required: true }),
      text('Service_Category', { required: true }),
      text('Quote_Description'),
      number('Quoted_Amount', { required: true, min: 0 }),
      number('Negotiated_Amount', { min: 0 }),
      text('Valid_Until'),
      text('Quote_Status'),
      text('Approval_Status'),
      text('Quote_Document_URL'),
      text('Notes'),
      createdAt()
    ]
  }
});

export const GOOGLE_SHEETS_SHEET_NAMES = Object.freeze(Object.keys(GOOGLE_SHEETS_SCHEMAS));

export class GoogleSheetsServiceError extends Error {
  constructor(statusCode, code, publicMessage, publicDetails) {
    super(publicMessage);
    this.name = 'GoogleSheetsServiceError';
    this.provider = 'google_sheets';
    this.statusCode = statusCode;
    this.code = code;
    this.publicMessage = publicMessage;
    if (publicDetails) this.publicDetails = publicDetails;
  }
}

function getSpreadsheetId() {
  const config = getGoogleSheetsConfig();
  if (!config.spreadsheetIdConfigured) {
    throw new GoogleSheetsServiceError(
      503,
      'GOOGLE_SHEETS_NOT_CONFIGURED',
      'Google Sheets is not configured on the server.'
    );
  }
  return config.spreadsheetId;
}

function getDefinition(sheetName) {
  const definition = GOOGLE_SHEETS_SCHEMAS[sheetName];
  if (!definition) {
    throw new GoogleSheetsServiceError(
      404,
      'GOOGLE_SHEETS_UNKNOWN_TAB',
      'The requested spreadsheet tab is not supported.'
    );
  }
  return definition;
}

function getSheetsClient(sessionId) {
  try {
    const auth = getGoogleOAuthClient(sessionId);
    return google.sheets({ version: 'v4', auth });
  } catch (error) {
    if (error instanceof GoogleOAuthServiceError) {
      throw new GoogleSheetsServiceError(
        error.statusCode,
        error.code,
        error.publicMessage
      );
    }
    throw error;
  }
}

function safeProviderCode(error) {
  const candidate = error?.response?.data?.error?.status
    || error?.response?.data?.error
    || error?.code;
  return typeof candidate === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(candidate)
    ? candidate
    : 'PROVIDER_ERROR';
}

function handleGoogleApiError(error, operation, sheetName) {
  if (error instanceof GoogleSheetsServiceError) return error;
  if (error instanceof GoogleOAuthServiceError) {
    return new GoogleSheetsServiceError(
      error.statusCode,
      error.code,
      error.publicMessage
    );
  }

  const status = Number(error?.response?.status);
  const providerCode = safeProviderCode(error);
  console.error('Google Sheets API request failed.', {
    operation,
    sheetName,
    status: Number.isInteger(status) ? status : undefined,
    code: providerCode
  });

  if (status === 401 || providerCode === 'invalid_grant' || providerCode === 'UNAUTHENTICATED') {
    return new GoogleSheetsServiceError(
      401,
      'GOOGLE_AUTHORIZATION_EXPIRED',
      'Google authorization expired or was revoked. Reconnect Google Drive.'
    );
  }
  if (
    status === 429
    || ['RESOURCE_EXHAUSTED', 'rateLimitExceeded', 'userRateLimitExceeded'].includes(providerCode)
  ) {
    return new GoogleSheetsServiceError(
      503,
      'GOOGLE_SHEETS_RATE_LIMITED',
      'Google Sheets is temporarily rate-limiting requests. Try again shortly.'
    );
  }
  if (status === 403) {
    return new GoogleSheetsServiceError(
      403,
      'GOOGLE_SHEETS_PERMISSION_DENIED',
      'Google Sheets access was denied. Reauthorize the account with the required permission.'
    );
  }
  if (status === 404) {
    return new GoogleSheetsServiceError(
      404,
      'GOOGLE_SHEETS_RESOURCE_NOT_FOUND',
      'The configured spreadsheet or tab could not be found.'
    );
  }
  if (status === 400) {
    return new GoogleSheetsServiceError(
      400,
      'GOOGLE_SHEETS_INVALID_REQUEST',
      'Google Sheets rejected the request. Check the spreadsheet schema and values.'
    );
  }
  return new GoogleSheetsServiceError(
    502,
    'GOOGLE_SHEETS_PROVIDER_ERROR',
    'Google Sheets could not complete the request. Try again shortly.'
  );
}

async function providerCall(operation, sheetName, callback) {
  try {
    return await callback();
  } catch (error) {
    throw handleGoogleApiError(error, operation, sheetName);
  }
}

function quoteSheetName(sheetName) {
  return `'${sheetName.replaceAll("'", "''")}'`;
}

function columnLetter(columnNumber) {
  let number = columnNumber;
  let result = '';
  while (number > 0) {
    const remainder = (number - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    number = Math.floor((number - 1) / 26);
  }
  return result;
}

function toHeaderValues(definition) {
  return definition.columns.map(item => item.header);
}

async function getMetadataWithClient(client, spreadsheetId) {
  const response = await providerCall('metadata', undefined, () => client.spreadsheets.get({
    spreadsheetId,
    fields: 'spreadsheetId,properties(title),sheets(properties(sheetId,title,index,gridProperties(rowCount,columnCount)))'
  }));
  const sheets = (response.data.sheets || []).map(({ properties = {} }) => ({
    sheetId: properties.sheetId,
    title: properties.title,
    index: properties.index,
    rowCount: properties.gridProperties?.rowCount,
    columnCount: properties.gridProperties?.columnCount
  }));
  const availableNames = new Set(sheets.map(sheet => sheet.title));
  return {
    spreadsheetId: response.data.spreadsheetId,
    title: response.data.properties?.title || '',
    sheets,
    requiredSheets: [...GOOGLE_SHEETS_SHEET_NAMES],
    missingSheets: GOOGLE_SHEETS_SHEET_NAMES.filter(name => !availableNames.has(name))
  };
}

async function getHeaderInfoWithClient(client, spreadsheetId, sheetName) {
  const definition = getDefinition(sheetName);
  const metadata = await getMetadataWithClient(client, spreadsheetId);
  if (!metadata.sheets.some(sheet => sheet.title === sheetName)) {
    throw new GoogleSheetsServiceError(
      404,
      'GOOGLE_SHEETS_TAB_NOT_FOUND',
      'The requested spreadsheet tab does not exist. Tabs are never created automatically.'
    );
  }

  const lastColumn = columnLetter(definition.columns.length);
  const response = await providerCall('read_headers', sheetName, () => client.spreadsheets.values.get({
    spreadsheetId,
    range: `${quoteSheetName(sheetName)}!A1:${lastColumn}1`,
    majorDimension: 'ROWS'
  }));
  const actualHeaders = (response.data.values?.[0] || []).map(value => String(value));
  const expectedHeaders = toHeaderValues(definition);
  return {
    sheetName,
    headers: actualHeaders,
    expectedHeaders,
    schemaMatches: actualHeaders.length === expectedHeaders.length
      && actualHeaders.every((header, index) => header === expectedHeaders[index])
  };
}

function ensureSchema(headerInfo) {
  if (headerInfo.schemaMatches) return;
  throw new GoogleSheetsServiceError(
    409,
    'GOOGLE_SHEETS_SCHEMA_MISMATCH',
    `The ${headerInfo.sheetName} tab headers do not match the configured schema. No data was written.`,
    {
      expectedHeaders: headerInfo.expectedHeaders,
      actualHeaders: headerInfo.headers
    }
  );
}

function isPlainObject(value) {
  return value !== null
    && typeof value === 'object'
    && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

function validateRecord(sheetName, record, { partial = false } = {}) {
  const definition = getDefinition(sheetName);
  if (!isPlainObject(record)) {
    throw new GoogleSheetsServiceError(400, 'GOOGLE_SHEETS_INVALID_RECORD', 'Send a record object.');
  }

  const writableColumns = definition.columns.filter(item => !item.generated);
  const writableFields = new Set(writableColumns.map(item => item.field));
  const serverManagedFields = new Set(definition.columns
    .filter(item => item.generated)
    .map(item => item.field));
  const unknownFields = Object.keys(record).filter(field => !writableFields.has(field));
  if (unknownFields.length > 0) {
    const serverManaged = unknownFields.some(field => serverManagedFields.has(field));
    throw new GoogleSheetsServiceError(
      400,
      serverManaged ? 'GOOGLE_SHEETS_SERVER_MANAGED_FIELD' : 'GOOGLE_SHEETS_UNKNOWN_FIELD',
      serverManaged
        ? 'Record IDs and creation timestamps are generated by the server.'
        : 'The record contains fields that are not in the sheet schema.'
    );
  }

  if (partial && Object.keys(record).length === 0) {
    throw new GoogleSheetsServiceError(400, 'GOOGLE_SHEETS_EMPTY_PATCH', 'Provide at least one field to update.');
  }

  const values = {};
  for (const item of writableColumns) {
    const value = record[item.field];
    if (value === undefined) {
      if (!partial && item.required) {
        throw new GoogleSheetsServiceError(
          400,
          'GOOGLE_SHEETS_REQUIRED_FIELD',
          `The ${item.field} field is required for ${sheetName}.`
        );
      }
      continue;
    }
    if (value === null) {
      if (item.required) {
        throw new GoogleSheetsServiceError(
          400,
          'GOOGLE_SHEETS_REQUIRED_FIELD',
          `The ${item.field} field is required for ${sheetName}.`
        );
      }
      values[item.field] = '';
      continue;
    }
    if (item.type === 'number') {
      if (typeof value !== 'number' || !Number.isFinite(value)
        || (item.integer && !Number.isInteger(value))
        || (item.min !== undefined && value < item.min)
        || (item.max !== undefined && value > item.max)) {
        throw new GoogleSheetsServiceError(
          400,
          'GOOGLE_SHEETS_INVALID_FIELD',
          `The ${item.field} field has an invalid value.`
        );
      }
      values[item.field] = value;
      continue;
    }
    if (typeof value !== 'string' || value.length > 5_000 || value.includes('\u0000')) {
      throw new GoogleSheetsServiceError(
        400,
        'GOOGLE_SHEETS_INVALID_FIELD',
        `The ${item.field} field must be text of 5000 characters or fewer.`
      );
    }
    const cleanValue = value.trim();
    if (item.required && !cleanValue) {
      throw new GoogleSheetsServiceError(
        400,
        'GOOGLE_SHEETS_REQUIRED_FIELD',
        `The ${item.field} field is required for ${sheetName}.`
      );
    }
    values[item.field] = cleanValue;
  }

  if (!partial) {
    for (const field of definition.requiredFields) {
      if (values[field] === undefined || values[field] === '') {
        throw new GoogleSheetsServiceError(
          400,
          'GOOGLE_SHEETS_REQUIRED_FIELD',
          `The ${field} field is required for ${sheetName}.`
        );
      }
    }
  }
  return values;
}

function createRow(definition, values, recordId) {
  const createdAtValue = new Date().toISOString();
  return definition.columns.map(item => {
    if (item.generated === 'id') return recordId;
    if (item.generated === 'createdAt') return createdAtValue;
    return values[item.field] ?? '';
  });
}

function mapRow(definition, values) {
  return Object.fromEntries(definition.columns.map((item, index) => [
    item.header,
    values[index] ?? ''
  ]));
}

function getRecordIdColumn(definition) {
  const index = definition.columns.findIndex(item => item.field === definition.idField);
  return columnLetter(index + 1);
}

async function getRecordIdValues(client, spreadsheetId, sheetName, definition) {
  const idColumn = getRecordIdColumn(definition);
  const response = await providerCall('read_record_ids', sheetName, () => client.spreadsheets.values.get({
    spreadsheetId,
    range: `${quoteSheetName(sheetName)}!${idColumn}2:${idColumn}`,
    majorDimension: 'COLUMNS'
  }));
  return response.data.values?.[0] || [];
}

function validateRecordId(recordId) {
  if (typeof recordId !== 'string' || !/^[A-Za-z0-9_.-]{1,128}$/.test(recordId)) {
    throw new GoogleSheetsServiceError(400, 'GOOGLE_SHEETS_INVALID_RECORD_ID', 'The record ID is invalid.');
  }
}

function validateIdempotencyKey(idempotencyKey) {
  if (idempotencyKey === undefined) return '';
  if (typeof idempotencyKey !== 'string' || !/^[A-Za-z0-9._~-]{1,128}$/.test(idempotencyKey)) {
    throw new GoogleSheetsServiceError(
      400,
      'GOOGLE_SHEETS_INVALID_IDEMPOTENCY_KEY',
      'The Idempotency-Key header must contain 1 to 128 URL-safe characters.'
    );
  }
  return idempotencyKey;
}

function hash(value) {
  return createHash('sha256').update(value).digest('hex');
}

function pruneIdempotencyEntries() {
  const now = Date.now();
  for (const [key, entry] of idempotencyEntries) {
    if (entry.expiresAt <= now) idempotencyEntries.delete(key);
  }
  while (idempotencyEntries.size >= MAX_IDEMPOTENCY_ENTRIES) {
    idempotencyEntries.delete(idempotencyEntries.keys().next().value);
  }
}

function validatePagination(limit, offset) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) {
    throw new GoogleSheetsServiceError(400, 'GOOGLE_SHEETS_INVALID_LIMIT', 'Limit must be between 1 and 500.');
  }
  if (!Number.isInteger(offset) || offset < 0 || offset > 1_000_000) {
    throw new GoogleSheetsServiceError(400, 'GOOGLE_SHEETS_INVALID_OFFSET', 'Offset must be between 0 and 1000000.');
  }
}

export function getExpectedSheetHeaders(sheetName) {
  return toHeaderValues(getDefinition(sheetName));
}

export async function getSpreadsheetMetadata(sessionId) {
  const spreadsheetId = getSpreadsheetId();
  const client = getSheetsClient(sessionId);
  return getMetadataWithClient(client, spreadsheetId);
}

export async function getSheetHeaderInfo(sessionId, sheetName) {
  const spreadsheetId = getSpreadsheetId();
  const client = getSheetsClient(sessionId);
  return getHeaderInfoWithClient(client, spreadsheetId, sheetName);
}

export async function readSheetRecords(sessionId, sheetName, { limit = 100, offset = 0 } = {}) {
  validatePagination(limit, offset);
  const definition = getDefinition(sheetName);
  const spreadsheetId = getSpreadsheetId();
  const client = getSheetsClient(sessionId);
  const headerInfo = await getHeaderInfoWithClient(client, spreadsheetId, sheetName);
  ensureSchema(headerInfo);

  const firstRow = offset + 2;
  const lastRow = firstRow + limit - 1;
  const lastColumn = columnLetter(definition.columns.length);
  const response = await providerCall('read_records', sheetName, () => client.spreadsheets.values.get({
    spreadsheetId,
    range: `${quoteSheetName(sheetName)}!A${firstRow}:${lastColumn}${lastRow}`,
    majorDimension: 'ROWS'
  }));
  const rows = response.data.values || [];
  return {
    records: rows
      .filter(row => row.some(value => value !== ''))
      .map(row => mapRow(definition, row)),
    limit,
    offset,
    nextOffset: rows.length === limit ? offset + limit : null
  };
}

async function appendValidatedRecord(sessionId, sheetName, definition, values) {
  const spreadsheetId = getSpreadsheetId();
  const client = getSheetsClient(sessionId);
  const headerInfo = await getHeaderInfoWithClient(client, spreadsheetId, sheetName);
  ensureSchema(headerInfo);

  const existingIds = await getRecordIdValues(client, spreadsheetId, sheetName, definition);
  let recordId = randomUUID();
  for (let attempt = 0; existingIds.some(value => String(value) === recordId) && attempt < 3; attempt += 1) {
    recordId = randomUUID();
  }
  if (existingIds.some(value => String(value) === recordId)) {
    throw new GoogleSheetsServiceError(
      503,
      'GOOGLE_SHEETS_ID_GENERATION_FAILED',
      'A unique record ID could not be generated. Try again.'
    );
  }

  const lastColumn = columnLetter(definition.columns.length);
  await providerCall('append_record', sheetName, () => client.spreadsheets.values.append({
    spreadsheetId,
    range: `${quoteSheetName(sheetName)}!A:${lastColumn}`,
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    includeValuesInResponse: false,
    requestBody: {
      majorDimension: 'ROWS',
      values: [createRow(definition, values, recordId)]
    }
  }));
  return { recordId };
}

export async function appendSheetRecord(sessionId, sheetName, record, { idempotencyKey } = {}) {
  const definition = getDefinition(sheetName);
  const values = validateRecord(sheetName, record);
  const key = validateIdempotencyKey(idempotencyKey);
  if (!key) return appendValidatedRecord(sessionId, sheetName, definition, values);

  const requestKey = hash(`${sessionId}\u0000${sheetName}\u0000${key}`);
  const payloadHash = hash(JSON.stringify(Object.entries(values).sort(([left], [right]) => left.localeCompare(right))));
  pruneIdempotencyEntries();

  const cached = idempotencyEntries.get(requestKey);
  if (cached) {
    if (cached.payloadHash !== payloadHash) {
      throw new GoogleSheetsServiceError(
        409,
        'GOOGLE_SHEETS_IDEMPOTENCY_KEY_REUSED',
        'This Idempotency-Key was already used with a different record.'
      );
    }
    return { recordId: cached.recordId, duplicate: true };
  }

  const pending = pendingIdempotencyRequests.get(requestKey);
  if (pending) {
    if (pending.payloadHash !== payloadHash) {
      throw new GoogleSheetsServiceError(
        409,
        'GOOGLE_SHEETS_IDEMPOTENCY_KEY_REUSED',
        'This Idempotency-Key was already used with a different record.'
      );
    }
    const result = await pending.promise;
    return { ...result, duplicate: true };
  }

  const promise = appendValidatedRecord(sessionId, sheetName, definition, values);
  pendingIdempotencyRequests.set(requestKey, { payloadHash, promise });
  try {
    const result = await promise;
    idempotencyEntries.set(requestKey, {
      payloadHash,
      recordId: result.recordId,
      expiresAt: Date.now() + IDEMPOTENCY_TTL_MS
    });
    return result;
  } finally {
    pendingIdempotencyRequests.delete(requestKey);
  }
}

export async function updateSheetRecord(sessionId, sheetName, recordId, patch) {
  validateRecordId(recordId);
  const definition = getDefinition(sheetName);
  const values = validateRecord(sheetName, patch, { partial: true });
  const spreadsheetId = getSpreadsheetId();
  const client = getSheetsClient(sessionId);
  const headerInfo = await getHeaderInfoWithClient(client, spreadsheetId, sheetName);
  ensureSchema(headerInfo);

  const ids = await getRecordIdValues(client, spreadsheetId, sheetName, definition);
  const matchingRows = [];
  ids.forEach((value, index) => {
    if (String(value) === recordId) matchingRows.push(index + 2);
  });
  if (matchingRows.length === 0) {
    throw new GoogleSheetsServiceError(404, 'GOOGLE_SHEETS_RECORD_NOT_FOUND', 'The record was not found.');
  }
  if (matchingRows.length > 1) {
    throw new GoogleSheetsServiceError(
      409,
      'GOOGLE_SHEETS_DUPLICATE_RECORD_ID',
      'Multiple rows have this record ID. No update was made.'
    );
  }

  const rowNumber = matchingRows[0];
  const data = definition.columns
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => Object.hasOwn(values, item.field))
    .map(({ item, index }) => ({
      range: `${quoteSheetName(sheetName)}!${columnLetter(index + 1)}${rowNumber}`,
      majorDimension: 'ROWS',
      values: [[values[item.field]]]
    }));

  await providerCall('update_record', sheetName, () => client.spreadsheets.values.batchUpdate({
    spreadsheetId,
    requestBody: {
      valueInputOption: 'RAW',
      data
    }
  }));
  return { recordId, updatedFields: data.length };
}
