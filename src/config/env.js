export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-20b';
export const DEFAULT_FRONTEND_ORIGIN = 'http://localhost:5500';
export const DEFAULT_GOOGLE_REDIRECT_URI = 'http://127.0.0.1:5000/api/auth/google/callback';
export const ENQUIRY_EMAIL_RECIPIENT = 'aseventworks@gmail.com';

const placeholderGeminiKeys = new Set([
  'your_gemini_api_key',
  'your_api_key',
  'replace_me'
]);

const placeholderGroqKeys = new Set([
  'your_groq_api_key',
  'your_api_key',
  'replace_me'
]);

const placeholderGoogleCredentials = new Set([
  'your_google_client_id',
  'your_google_client_secret',
  'your_client_id',
  'your_client_secret',
  'replace_me'
]);

const placeholderGoogleSheetsAdminTokens = new Set([
  'your_google_sheets_admin_token',
  'generate_a_random_32_byte_token',
  'generate_random_32_byte_token',
  'replace_me'
]);

const placeholderGoogleSheetsSpreadsheetIds = new Set([
  'your_spreadsheet_id',
  'your_google_sheets_spreadsheet_id',
  'replace_me'
]);

export function getGeminiConfig() {
  const candidate = process.env.GEMINI_API_KEY?.trim() || '';
  const apiKey = placeholderGeminiKeys.has(candidate.toLowerCase()) ? '' : candidate;

  return {
    apiKey,
    configured: Boolean(apiKey),
    model: process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL
  };
}

export function getGroqConfig() {
  const candidate = process.env.GROQ_API_KEY?.trim() || '';
  const apiKey = placeholderGroqKeys.has(candidate.toLowerCase()) ? '' : candidate;

  return {
    apiKey,
    configured: Boolean(apiKey),
    model: process.env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL
  };
}

const placeholderGmailValues = new Set([
  'your_gmail_address',
  'your_gmail_app_password',
  'replace_me'
]);

export function getGmailSmtpConfig() {
  const username = process.env.GMAIL_SMTP_USER?.trim() || '';
  const appPassword = process.env.GMAIL_SMTP_APP_PASSWORD?.replace(/\s/g, '') || '';
  const hasPlaceholder = [username, appPassword]
    .some(value => placeholderGmailValues.has(value.toLowerCase()));
  const usernameIsEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username);

  return {
    username,
    appPassword,
    configured: usernameIsEmail && appPassword.length >= 12 && !hasPlaceholder
  };
}

export function getEnquiryQueueEncryptionKey(env = process.env) {
  const encoded = env.ENQUIRY_QUEUE_ENCRYPTION_KEY?.trim() || '';
  if (/^[A-Fa-f0-9]{64}$/.test(encoded)) return Buffer.from(encoded, 'hex');
  if (!/^[A-Za-z0-9+/]{43}=$/.test(encoded)) return null;
  const key = Buffer.from(encoded, 'base64');
  return key.length === 32 && key.toString('base64') === encoded ? key : null;
}

export function getGoogleOAuthConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';
  const redirectUri = process.env.GOOGLE_REDIRECT_URI?.trim() || '';
  const hasPlaceholder = [
    clientId,
    clientSecret,
    redirectUri
  ].some(value => placeholderGoogleCredentials.has(value.toLowerCase()));

  return {
    clientId,
    clientSecret,
    redirectUri,
    configured: Boolean(clientId && clientSecret && redirectUri && !hasPlaceholder)
  };
}

export function getGoogleSheetsConfig() {
  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim() || '';
  const adminToken = process.env.GOOGLE_SHEETS_ADMIN_TOKEN?.trim() || '';
  const spreadsheetIdConfigured = /^[A-Za-z0-9_-]{20,100}$/.test(spreadsheetId)
    && !placeholderGoogleSheetsSpreadsheetIds.has(spreadsheetId.toLowerCase());
  const adminTokenConfigured = adminToken.length >= 32
    && !/\s/.test(adminToken)
    && !placeholderGoogleSheetsAdminTokens.has(adminToken.toLowerCase());

  return {
    spreadsheetId: spreadsheetIdConfigured ? spreadsheetId : '',
    spreadsheetIdConfigured,
    adminToken: adminTokenConfigured ? adminToken : '',
    adminTokenConfigured,
    configured: spreadsheetIdConfigured && adminTokenConfigured
  };
}

export function getServerConfig(env = process.env) {
  const port = env.PORT ? Number(env.PORT) : 5000;
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  return {
    host: env.NODE_ENV === 'production' ? '0.0.0.0' : env.HOST?.trim() || '127.0.0.1',
    port,
    frontendOrigin: env.FRONTEND_ORIGIN?.trim() || DEFAULT_FRONTEND_ORIGIN
  };
}
