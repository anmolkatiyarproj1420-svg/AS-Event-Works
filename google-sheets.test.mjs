import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import request from 'supertest';
import { google } from 'googleapis';
import { app } from './server.mjs';
import {
  GOOGLE_SHEETS_SCHEMAS,
  GOOGLE_SHEETS_SHEET_NAMES
} from './src/services/google-sheets.service.js';

const spreadsheetId = 'test-spreadsheet-id-1234567890';
const adminToken = 'test-admin-token-0123456789abcdef0123456789';
const callbackUri = 'http://127.0.0.1:5000/api/auth/google/callback';
const stateCookiePrefix = 'as_event_google_oauth_state_';
const sessionCookieName = 'as_event_google_drive_session=';
const originalOAuthGetToken = google.auth.OAuth2.prototype.getToken;
const originalGoogleSheets = google.sheets;
let savedEnvironment;
let driveSessionCookie;

const mockState = {
  calls: [],
  rows: {},
  ids: {},
  headerOverrides: {},
  failures: {},
  appends: [],
  batchUpdates: [],
  metadata: null
};

function saveEnvironment() {
  return {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    redirectUri: process.env.GOOGLE_REDIRECT_URI,
    spreadsheetId: process.env.GOOGLE_SHEETS_SPREADSHEET_ID,
    adminToken: process.env.GOOGLE_SHEETS_ADMIN_TOKEN
  };
}

function restoreEnvironment(saved) {
  const entries = [
    ['GOOGLE_CLIENT_ID', saved.clientId],
    ['GOOGLE_CLIENT_SECRET', saved.clientSecret],
    ['GOOGLE_REDIRECT_URI', saved.redirectUri],
    ['GOOGLE_SHEETS_SPREADSHEET_ID', saved.spreadsheetId],
    ['GOOGLE_SHEETS_ADMIN_TOKEN', saved.adminToken]
  ];
  for (const [name, value] of entries) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
}

function clearMockState() {
  mockState.calls = [];
  mockState.rows = {};
  mockState.ids = {};
  mockState.headerOverrides = {};
  mockState.failures = {};
  mockState.appends = [];
  mockState.batchUpdates = [];
  mockState.metadata = {
    data: {
      spreadsheetId,
      properties: { title: 'Test Spreadsheet' },
      sheets: GOOGLE_SHEETS_SHEET_NAMES.map((title, index) => ({
        properties: {
          sheetId: index + 1,
          title,
          index,
          gridProperties: { rowCount: 1_000, columnCount: 26 }
        }
      }))
    }
  };
}

function throwConfiguredFailure(operation) {
  const failure = mockState.failures[operation];
  if (failure) throw failure;
}

function getSheetName(range) {
  return /^'([^']+)'!/.exec(range)?.[1];
}

function mockGoogleSheets({ version, auth }) {
  assert.equal(version, 'v4');
  assert.ok(auth);
  return {
    spreadsheets: {
      get: async args => {
        mockState.calls.push({ operation: 'metadata', args });
        throwConfiguredFailure('metadata');
        return mockState.metadata;
      },
      values: {
        get: async args => {
          const sheetName = getSheetName(args.range);
          let operation = 'read_records';
          if (/!A1:[A-Z]+1$/.test(args.range)) operation = 'read_headers';
          else if (/![A-Z]+2:[A-Z]+$/.test(args.range)) operation = 'read_record_ids';
          mockState.calls.push({ operation, args });
          throwConfiguredFailure(operation);

          if (operation === 'read_headers') {
            const headers = mockState.headerOverrides[sheetName]
              || GOOGLE_SHEETS_SCHEMAS[sheetName].columns.map(item => item.header);
            return { data: { values: [headers] } };
          }
          if (operation === 'read_record_ids') {
            return { data: { values: [(mockState.ids[sheetName] || []).map(String)] } };
          }
          return { data: { values: mockState.rows[sheetName] || [] } };
        },
        append: async args => {
          mockState.calls.push({ operation: 'append_record', args });
          throwConfiguredFailure('append_record');
          mockState.appends.push(args);
          return { data: { updates: { updatedRows: 1 } } };
        },
        batchUpdate: async args => {
          mockState.calls.push({ operation: 'update_record', args });
          throwConfiguredFailure('update_record');
          mockState.batchUpdates.push(args);
          return { data: { totalUpdatedCells: args.requestBody.data.length } };
        }
      }
    }
  };
}

function providerError(status, code) {
  const error = new Error('private provider details must not be logged');
  error.code = code;
  error.response = { status, data: { error: { status: code } } };
  return error;
}

function sheetsRequest(method, path, {
  body,
  includeDriveCookie = true,
  admin = true,
  idempotencyKey
} = {}) {
  let call = request(app)[method](path);
  if (admin) call = call.set('Authorization', `Bearer ${adminToken}`);
  if (includeDriveCookie && driveSessionCookie) call = call.set('Cookie', driveSessionCookie);
  if (idempotencyKey) call = call.set('Idempotency-Key', idempotencyKey);
  if (body !== undefined) call = call.send(body);
  return call;
}

before(async () => {
  savedEnvironment = saveEnvironment();
  process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
  process.env.GOOGLE_CLIENT_SECRET = 'test-google-client-secret';
  process.env.GOOGLE_REDIRECT_URI = callbackUri;
  process.env.GOOGLE_SHEETS_SPREADSHEET_ID = spreadsheetId;
  process.env.GOOGLE_SHEETS_ADMIN_TOKEN = adminToken;
  clearMockState();
  google.sheets = mockGoogleSheets;
  google.auth.OAuth2.prototype.getToken = async () => ({
    tokens: {
      access_token: 'test-access-token-never-returned',
      refresh_token: 'test-refresh-token-never-returned',
      expiry_date: Date.now() + 60_000
    }
  });

  const start = await request(app).get('/api/auth/google').expect(302);
  const stateCookie = start.headers['set-cookie']
    .find(value => value.startsWith(stateCookiePrefix))
    .split(';', 1)[0];
  const state = new URL(start.headers.location).searchParams.get('state');
  const callback = await request(app)
    .get('/api/auth/google/callback')
    .query({ state, code: 'test-oauth-code' })
    .set('Cookie', stateCookie)
    .expect(200);
  driveSessionCookie = callback.headers['set-cookie']
    .find(value => value.startsWith(sessionCookieName))
    .split(';', 1)[0];
  google.auth.OAuth2.prototype.getToken = originalOAuthGetToken;
});

after(() => {
  google.auth.OAuth2.prototype.getToken = originalOAuthGetToken;
  google.sheets = originalGoogleSheets;
  restoreEnvironment(savedEnvironment);
});

beforeEach(() => {
  clearMockState();
});

test('all supported sheet schemas preserve exact supplied header order', () => {
  const expectedHeaders = {
    Event_Enquiries: [
      'Enquiry_ID', 'Customer_Name', 'Phone', 'Email', 'Event_Type', 'Event_Date',
      'City', 'State', 'Guest_Count', 'Budget', 'Required_Services',
      'Special_Requirements', 'Enquiry_Status', 'Created_At'
    ],
    Event_Budgets: [
      'Budget_ID', 'Event_ID', 'Blueprint_ID', 'Total_Budget', 'Venue_Cost',
      'Decoration_Cost', 'Catering_Cost', 'Photography_Cost', 'Entertainment_Cost',
      'Transport_Cost', 'Other_Cost', 'Contingency', 'Estimated_Per_Guest',
      'Actual_Total', 'Remaining_Budget', 'Created_At'
    ],
    Guest_Lists: [
      'Guest_ID', 'Event_ID', 'Guest_Name', 'Phone', 'Email', 'Guest_Category',
      'Plus_One', 'RSVP_Status', 'Meal_Preference', 'Invitation_Status',
      'Check_In_Status', 'Notes'
    ],
    Vendor_Directory: [
      'Vendor_ID', 'Business_Name', 'Contact_Person', 'Phone', 'Email',
      'Service_Category', 'Sub_Category', 'City', 'State', 'Coverage_Areas',
      'Starting_Price', 'Price_Unit', 'Portfolio_Link', 'Verification_Status',
      'Vendor_Status', 'Rating', 'Created_At'
    ],
    Event_Tasks: [
      'Task_ID', 'Event_ID', 'Task_Name', 'Task_Category', 'Assigned_To',
      'Start_Date', 'Due_Date', 'Priority', 'Task_Status', 'Dependencies',
      'Notes', 'Completed_At'
    ],
    Invitation_Records: [
      'Invitation_ID', 'Event_ID', 'Guest_ID', 'Template_ID', 'Design_Name',
      'Recipient_Name', 'Recipient_Phone', 'Personalized_Message', 'Asset_URL',
      'Export_Format', 'Delivery_Channel', 'Delivery_Status', 'Created_At'
    ],
    Booking_Records: [
      'Booking_ID', 'Enquiry_ID', 'Event_ID', 'Customer_Name', 'Phone',
      'Event_Type', 'Event_Date', 'Event_Location', 'Selected_Package',
      'Agreed_Amount', 'Advance_Amount', 'Booking_Status', 'Confirmation_Date',
      'Cancellation_Reason', 'Created_At'
    ],
    Payment_Records: [
      'Payment_ID', 'Booking_ID', 'Event_ID', 'Customer_Name', 'Payment_Type',
      'Payment_Amount', 'Payment_Method', 'Transaction_Reference', 'Payment_Date',
      'Payment_Status', 'Refund_Amount', 'Refund_Status', 'Notes', 'Created_At'
    ],
    Event_Expenses: [
      'Expense_ID', 'Event_ID', 'Booking_ID', 'Expense_Category',
      'Expense_Description', 'Vendor_ID', 'Vendor_Name', 'Estimated_Amount',
      'Actual_Amount', 'Payment_Status', 'Expense_Date', 'Receipt_URL', 'Notes',
      'Created_At'
    ],
    Vendor_Quotes: [
      'Quote_ID', 'Event_ID', 'Vendor_ID', 'Vendor_Name', 'Service_Category',
      'Quote_Description', 'Quoted_Amount', 'Negotiated_Amount', 'Valid_Until',
      'Quote_Status', 'Approval_Status', 'Quote_Document_URL', 'Notes', 'Created_At'
    ]
  };

  assert.deepEqual(GOOGLE_SHEETS_SHEET_NAMES, Object.keys(expectedHeaders));
  for (const [sheetName, headers] of Object.entries(expectedHeaders)) {
    assert.deepEqual(
      GOOGLE_SHEETS_SCHEMAS[sheetName].columns.map(item => item.header),
      headers,
      sheetName
    );
    assert.equal(GOOGLE_SHEETS_SCHEMAS[sheetName].columns[0].field, headers[0]);
  }
});

test('Sheets endpoints require an admin token and an OAuth session', async () => {
  const noAdmin = await sheetsRequest('get', '/api/google/sheets/metadata', { admin: false }).expect(401);
  assert.equal(noAdmin.body.code, 'GOOGLE_SHEETS_ADMIN_UNAUTHORIZED');

  const noOAuth = await sheetsRequest('get', '/api/google/sheets/metadata', {
    includeDriveCookie: false
  }).expect(401);
  assert.equal(noOAuth.body.code, 'GOOGLE_DRIVE_NOT_CONNECTED');
  assert.equal(mockState.calls.length, 0);
});

test('status confirms access only after a successful metadata read', async () => {
  const response = await sheetsRequest('get', '/api/google/sheets/status').expect(200);
  assert.equal(response.body.data.oauthConnected, true);
  assert.equal(response.body.data.sheetsAccessible, true);
  assert.equal(response.body.data.spreadsheetTitle, 'Test Spreadsheet');
  assert.deepEqual(response.body.data.missingTabs, []);
  assert.equal(mockState.calls[0].args.spreadsheetId, spreadsheetId);
  assert.doesNotMatch(response.text, /test-(?:access|refresh)-token/);
});

test('status reports no OAuth connection without exposing Sheets data', async () => {
  const response = await sheetsRequest('get', '/api/google/sheets/status', {
    includeDriveCookie: false
  }).expect(200);
  assert.deepEqual(response.body.data, { oauthConnected: false, sheetsAccessible: false });
  assert.equal(mockState.calls.length, 0);
});

test('metadata returns current tabs without creating or changing any tabs', async () => {
  const response = await sheetsRequest('get', '/api/google/sheets/metadata').expect(200);
  assert.deepEqual(response.body.data.requiredSheets, GOOGLE_SHEETS_SHEET_NAMES);
  assert.deepEqual(response.body.data.missingSheets, []);
  assert.equal(mockState.calls.filter(call => call.operation === 'metadata').length, 1);
  assert.equal(mockState.appends.length, 0);
  assert.equal(mockState.batchUpdates.length, 0);
});

test('headers endpoint reports exact expected and actual headers', async () => {
  const response = await sheetsRequest(
    'get',
    '/api/google/sheets/headers/Event_Enquiries'
  ).expect(200);
  const expected = GOOGLE_SHEETS_SCHEMAS.Event_Enquiries.columns.map(item => item.header);
  assert.deepEqual(response.body.data.headers, expected);
  assert.deepEqual(response.body.data.expectedHeaders, expected);
  assert.equal(response.body.data.schemaMatches, true);
});

test('valid appends use explicit column order and server-generated IDs', async () => {
  const response = await sheetsRequest('post', '/api/google/sheets/Event_Enquiries', {
    body: {
      Customer_Name: 'Test Customer',
      Phone: '5550100',
      Event_Type: 'Wedding',
      Guest_Count: 20,
      Budget: 50_000
    }
  }).expect(201);
  const append = mockState.appends[0];
  const row = append.requestBody.values[0];
  const headers = GOOGLE_SHEETS_SCHEMAS.Event_Enquiries.columns.map(item => item.header);

  assert.match(response.body.data.recordId, /^[0-9a-f-]{36}$/i);
  assert.equal(row[headers.indexOf('Enquiry_ID')], response.body.data.recordId);
  assert.equal(row[headers.indexOf('Customer_Name')], 'Test Customer');
  assert.equal(row[headers.indexOf('Guest_Count')], 20);
  assert.match(row[headers.indexOf('Created_At')], /^\d{4}-\d{2}-\d{2}T/);
  assert.equal(append.valueInputOption, 'RAW');
  assert.equal(append.insertDataOption, 'INSERT_ROWS');
  assert.equal(append.spreadsheetId, spreadsheetId);
});

test('Idempotency-Key prevents duplicate appends and rejects key reuse with different data', async () => {
  const body = {
    Customer_Name: 'Test Customer',
    Phone: '5550100',
    Event_Type: 'Wedding'
  };
  const first = await sheetsRequest('post', '/api/google/sheets/Event_Enquiries', {
    body,
    idempotencyKey: 'enquiry-retry-1'
  }).expect(201);
  const retry = await sheetsRequest('post', '/api/google/sheets/Event_Enquiries', {
    body,
    idempotencyKey: 'enquiry-retry-1'
  }).expect(201);
  assert.equal(first.body.data.recordId, retry.body.data.recordId);
  assert.equal(retry.body.data.duplicate, true);
  assert.equal(mockState.appends.length, 1);

  const conflict = await sheetsRequest('post', '/api/google/sheets/Event_Enquiries', {
    body: { ...body, Event_Type: 'Birthday' },
    idempotencyKey: 'enquiry-retry-1'
  }).expect(409);
  assert.equal(conflict.body.code, 'GOOGLE_SHEETS_IDEMPOTENCY_KEY_REUSED');
  assert.equal(mockState.appends.length, 1);
});

test('append rejects missing required fields before any Google API call', async () => {
  const response = await sheetsRequest('post', '/api/google/sheets/Event_Enquiries', {
    body: { Phone: '5550100', Event_Type: 'Wedding' }
  }).expect(400);
  assert.equal(response.body.code, 'GOOGLE_SHEETS_REQUIRED_FIELD');
  assert.equal(mockState.calls.length, 0);
  assert.equal(mockState.appends.length, 0);
});

test('unknown tabs are rejected and never created', async () => {
  const response = await sheetsRequest('post', '/api/google/sheets/Unknown_Tab', {
    body: { arbitrary: 'value' }
  }).expect(404);
  assert.equal(response.body.code, 'GOOGLE_SHEETS_UNKNOWN_TAB');
  assert.equal(mockState.calls.length, 0);
});

test('read endpoints use bounded pagination and map rows by explicit headers', async () => {
  const headers = GOOGLE_SHEETS_SCHEMAS.Event_Enquiries.columns.map(item => item.header);
  const values = headers.map(header => ({
    Enquiry_ID: 'enquiry-1',
    Customer_Name: 'Test Customer',
    Event_Type: 'Wedding',
    Guest_Count: 20
  })[header] ?? '');
  mockState.rows.Event_Enquiries = [values];

  const response = await sheetsRequest(
    'get',
    '/api/google/sheets/Event_Enquiries?limit=1&offset=2'
  ).expect(200);
  const recordsCall = mockState.calls.find(call => call.operation === 'read_records');
  assert.equal(recordsCall.args.range, "'Event_Enquiries'!A4:N4");
  assert.equal(response.body.data.records[0].Enquiry_ID, 'enquiry-1');
  assert.equal(response.body.data.records[0].Customer_Name, 'Test Customer');
  assert.equal(response.body.data.nextOffset, 3);
});

test('PATCH updates only supplied columns after locating the unique ID', async () => {
  mockState.ids.Guest_Lists = ['guest-1', 'guest-2'];
  const response = await sheetsRequest(
    'patch',
    '/api/google/sheets/Guest_Lists/guest-2',
    { body: { RSVP_Status: 'Confirmed', Notes: 'Updated by admin' } }
  ).expect(200);
  const updates = mockState.batchUpdates[0].requestBody.data;
  assert.equal(response.body.data.recordId, 'guest-2');
  assert.equal(response.body.data.updatedFields, 2);
  assert.deepEqual(updates.map(item => item.range), [
    "'Guest_Lists'!H3",
    "'Guest_Lists'!L3"
  ]);
  assert.equal(updates[0].values[0][0], 'Confirmed');
});

test('PATCH rejects duplicate matching IDs instead of choosing a row', async () => {
  mockState.ids.Guest_Lists = ['guest-1', 'guest-1'];
  const response = await sheetsRequest(
    'patch',
    '/api/google/sheets/Guest_Lists/guest-1',
    { body: { RSVP_Status: 'Confirmed' } }
  ).expect(409);
  assert.equal(response.body.code, 'GOOGLE_SHEETS_DUPLICATE_RECORD_ID');
  assert.equal(mockState.batchUpdates.length, 0);
});

test('schema mismatch is reported and prevents writes', async () => {
  mockState.headerOverrides.Event_Enquiries = ['Wrong_Header'];
  const headers = await sheetsRequest(
    'get',
    '/api/google/sheets/headers/Event_Enquiries'
  ).expect(200);
  assert.equal(headers.body.data.schemaMatches, false);

  const write = await sheetsRequest('post', '/api/google/sheets/Event_Enquiries', {
    body: { Customer_Name: 'Test', Phone: '5550100', Event_Type: 'Wedding' }
  }).expect(409);
  assert.equal(write.body.code, 'GOOGLE_SHEETS_SCHEMA_MISMATCH');
  assert.deepEqual(write.body.details.actualHeaders, ['Wrong_Header']);
  assert.equal(mockState.appends.length, 0);
});

test('expired or revoked Google authorization returns a safe reconnect error', async () => {
  mockState.failures.metadata = providerError(401, 'invalid_grant');
  const response = await sheetsRequest('get', '/api/google/sheets/metadata').expect(401);
  assert.equal(response.body.code, 'GOOGLE_AUTHORIZATION_EXPIRED');
  assert.doesNotMatch(response.text, /test-(?:access|refresh)-token/);
});

test('Google API rate limits are mapped safely and logs omit row data and tokens', async () => {
  mockState.failures.metadata = providerError(429, 'RESOURCE_EXHAUSTED');
  const originalConsoleError = console.error;
  const log = [];
  console.error = (...args) => log.push(args);
  try {
    const response = await sheetsRequest('get', '/api/google/sheets/metadata').expect(503);
    assert.equal(response.body.code, 'GOOGLE_SHEETS_RATE_LIMITED');
    const loggedText = JSON.stringify(log);
    assert.doesNotMatch(loggedText, /test-(?:access|refresh)-token|private provider details/);
  } finally {
    console.error = originalConsoleError;
  }
});

test('admin configuration is required and unknown request fields are rejected', async () => {
  const savedToken = process.env.GOOGLE_SHEETS_ADMIN_TOKEN;
  delete process.env.GOOGLE_SHEETS_ADMIN_TOKEN;
  try {
    const unconfigured = await request(app)
      .get('/api/google/sheets/status')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(503);
    assert.equal(unconfigured.body.code, 'GOOGLE_SHEETS_ADMIN_NOT_CONFIGURED');
  } finally {
    process.env.GOOGLE_SHEETS_ADMIN_TOKEN = savedToken;
  }

  const invalid = await sheetsRequest('post', '/api/google/sheets/Event_Enquiries', {
    body: {
      Customer_Name: 'Test Customer',
      Phone: '5550100',
      Event_Type: 'Wedding',
      Unexpected_Field: 'must be rejected'
    }
  }).expect(400);
  assert.equal(invalid.body.code, 'GOOGLE_SHEETS_UNKNOWN_FIELD');
  assert.equal(mockState.appends.length, 0);
});

