# AS Event Works API Setup

The project already has a root-level Express server. The Event Blueprint Maker uses the existing Gemini and Groq services through that backend; OpenAI remains optional for separate assistant and planning tools.

## Local setup

Requirements: Node.js 20.19 or later. The dependency set is compatible with Node.js 20.19.

Install dependencies and copy the example configuration if you do not already have `.env`:

```powershell
npm.cmd install
Copy-Item .env.example .env
```

The root `.env.example` contains:

```dotenv
HOST=0.0.0.0
PORT=5000
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o-mini
GEMINI_API_KEY=YOUR_GEMINI_API_KEY
GEMINI_MODEL=gemini-3.5-flash-lite
GROQ_API_KEY=YOUR_GROQ_API_KEY
GROQ_MODEL=openai/gpt-oss-20b
GOOGLE_CLIENT_ID=YOUR_GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET=YOUR_GOOGLE_CLIENT_SECRET
GOOGLE_REDIRECT_URI=http://127.0.0.1:5000/api/auth/google/callback
GOOGLE_SHEETS_SPREADSHEET_ID=YOUR_SPREADSHEET_ID
GOOGLE_SHEETS_ADMIN_TOKEN=GENERATE_RANDOM_32_BYTE_TOKEN
GMAIL_SMTP_USER=
GMAIL_SMTP_APP_PASSWORD=
ENQUIRY_QUEUE_ENCRYPTION_KEY=
FRONTEND_ORIGIN=http://localhost:5500
```

Set `GEMINI_API_KEY` for primary blueprint generation and `GROQ_API_KEY` for automatic fallback in the ignored root `.env`. `OPENAI_API_KEY` is optional and is not required by the Event Blueprint Maker. Keep keys out of HTML, browser JavaScript, logs, chat messages and version control. `GEMINI_MODEL` and `GROQ_MODEL` are configurable.

Start the backend and the existing website together:

```powershell
npm.cmd run dev
```

The server runs at `http://localhost:5000`. Use `npm.cmd start` without watch mode. The server serves the current frontend at its root and binds to `127.0.0.1` by default in development; production always binds to `0.0.0.0`.

Alternatively, run the frontend with VS Code Live Server at `http://localhost:5500`; the browser automatically sends API requests to `http://localhost:5000`. CORS allows only the configured `FRONTEND_ORIGIN`. For a different split frontend/backend origin, set `window.ASEW_API_BASE_URL` before `script.js` loads and set `FRONTEND_ORIGIN` to the exact frontend origin, then restart the backend.

## Voroa deployment

The Node.js app, `package.json`, and `server.mjs` are at the repository root; there is no `Backend` subdirectory or separate frontend build. Configure Voroa with the repository root as its Root Directory, Node.js 20.19 or later, `npm ci --omit=dev` as the Build Command, and `npm start` as the Start Command. Voroa must provide `PORT`; do not set a fixed production port. The production server binds to `0.0.0.0`. If deploying from the included Dockerfile, its health check uses the same runtime `PORT` and requests `/api/health`.

Set `NODE_ENV=production` and `FRONTEND_ORIGIN` to the exact public site origin (for example, `https://as-event-works.getvoroa.com`). Configure provider credentials through Voroa's environment settings, not repository files. Blueprint generation requires at least one of `GEMINI_API_KEY` or `GROQ_API_KEY`; configure both for fallback. Enquiry persistence requires `ENQUIRY_QUEUE_ENCRYPTION_KEY`. Gmail (`GMAIL_SMTP_USER`, `GMAIL_SMTP_APP_PASSWORD`), OpenAI (`OPENAI_API_KEY`), and Google OAuth/Sheets (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `GOOGLE_SHEETS_SPREADSHEET_ID`, `GOOGLE_SHEETS_ADMIN_TOKEN`) are optional integrations and can be added when enabled. Use the actual Voroa public origin for Google OAuth's redirect URI if that integration is enabled.

## Gemini test endpoint

`POST /api/ai/gemini-test` accepts a JSON message from 1 to 2000 characters:

```json
{
  "message": "Suggest a birthday theme for 30 guests within ₹10000."
}
```

A configured backend returns `{ "success": true, "provider": "gemini", "reply": "..." }`. If the key is missing or still a placeholder, the route returns a safe `503` configuration error. The route has request-size limits, a per-IP AI rate limit, input validation, a provider timeout and sanitized errors. `GET /api/health` reports whether Gemini is configured and the model name, never the API key.

The reusable browser helper is served at `/js/services/api.js` and exported from `js/services/api.js`. It does not contain a key or change the current UI. Use it from a module; the call's promise is the loading state and it returns the success payload or throws an error:

```js
import { testGemini } from '/js/services/api.js';

const result = await testGemini('Suggest a birthday theme.', {
  apiBaseUrl: 'http://localhost:5000'
});
```

`apiBaseUrl` can be omitted when the page is served by the backend itself.

## Event Blueprint Maker

`POST /api/ai/blueprint` accepts event type/name, location, date, guest count, whole-rupee budget, preferences, duration, venue/theme preferences and selected services. The server calls the existing Gemini text service first with a JSON Schema, validates exactly five distinct complete concepts, and falls back to the existing Groq service if Gemini fails or returns invalid data. Groq uses schema-guided JSON output, followed by the same strict application validation. Groq is used only when `GROQ_API_KEY` is configured. Gemini retries one transient 5xx/408 failure; neither provider retries HTTP 429, and invalid Groq output is not sent through an immediate corrective request.

The response is `{ "provider": "gemini" | "groq", "blueprint": { ... } }`. Every concept includes venue, décor, catering, entertainment, management, services, timeline and a budget split. Percentages are normalized and rupee allocations are calculated in application code so every split sums exactly to the submitted budget. The server validates the five concepts and derives the top-level checklist, materials and planning guidance from the validated concepts and customer input. Invalid model output and provider failures return explicit errors; a failed live request never silently becomes a demo response. The frontend's separate local templates are marked “not AI-generated” and can be previewed explicitly.

`GET /api/health` includes a `blueprint` status identifying Gemini as primary and Groq as fallback, without exposing credentials. Neither the blueprint route nor its frontend requires an OpenAI key.

## Google Drive OAuth

The backend OAuth flow uses these server-only settings:

```dotenv
GOOGLE_CLIENT_ID=YOUR_GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET=YOUR_GOOGLE_CLIENT_SECRET
GOOGLE_REDIRECT_URI=http://127.0.0.1:5000/api/auth/google/callback
```

Register that exact redirect URI in the Google Cloud OAuth client. `GET /api/auth/google` starts authorization, `GET /api/auth/google/callback` validates the one-time state and exchanges the code, and `GET /api/auth/google/status` reports connection status without returning credentials. The requested scopes are `drive.file` and `spreadsheets`. The former limits Drive access to files created or opened by the application; the Sheets scope grants read/write access to the user's spreadsheets.

OAuth state and connection sessions are bound to `HttpOnly`, `SameSite=Lax` cookies. OAuth tokens are held only in server-process memory and are never returned to the browser; restarting the server requires reconnecting. The OAuth start route reuses an existing session during reauthorization so a newly returned token without a refresh token does not discard the stored refresh token. Use a protected, encrypted server-side store before deploying a multi-instance or persistent production integration. The Drive OAuth client is reused by both Drive and Sheets; no Drive file-operation routes have been added.

## Google Sheets backend

The Sheets API uses these server-only settings:

```dotenv
GOOGLE_SHEETS_SPREADSHEET_ID=YOUR_SPREADSHEET_ID
GOOGLE_SHEETS_ADMIN_TOKEN=GENERATE_RANDOM_32_BYTE_TOKEN
```

Set `GOOGLE_SHEETS_SPREADSHEET_ID` to the spreadsheet ID supplied for this project. `GOOGLE_SHEETS_ADMIN_TOKEN` must be a private random value of at least 32 characters, obtained from a trusted secret manager or generated and stored directly in the ignored root `.env` without printing it. Never put it in frontend code. Every Sheets endpoint requires `Authorization: Bearer <GOOGLE_SHEETS_ADMIN_TOKEN>`. Metadata, header, read, append, and update endpoints additionally require the existing Google Drive session cookie; the status endpoint reports an unconnected OAuth session without making a provider request. The configured CORS origin is restricted and credentials are enabled for that origin.

After adding the scope, restart the backend and reauthorize at `http://127.0.0.1:5000/api/auth/google?forceConsent=1`. The route requests `drive.file` and `spreadsheets`, uses incremental authorization and offline access, and only adds `prompt=consent` when `forceConsent=1` is supplied. Complete Google consent in the same browser session that will make the Sheets requests.

Endpoints are mounted at `/api/google/sheets`:

| Method and path | Purpose |
| --- | --- |
| `GET /status` | Requires the admin token; performs a spreadsheet metadata read before reporting Sheets access as available. |
| `GET /metadata` | Lists spreadsheet metadata, available tabs, and required tabs that are missing. |
| `GET /headers/:sheetName` | Returns actual and expected headers and whether they match exactly. |
| `POST /:sheetName` | Appends a validated record and generates its ID and `Created_At` where present. An optional `Idempotency-Key` prevents duplicate retries during the current server process. |
| `GET /:sheetName?limit=100&offset=0` | Reads at most 500 records per page. |
| `PATCH /:sheetName/:recordId` | Updates only supplied fields for the matching unique ID. |

Supported tab names and header order are fixed to the ten supplied schemas: `Event_Enquiries`, `Event_Budgets`, `Guest_Lists`, `Vendor_Directory`, `Event_Tasks`, `Invitation_Records`, `Booking_Records`, `Payment_Records`, `Event_Expenses`, and `Vendor_Quotes`. Field keys in request bodies use the exact column names. IDs and creation timestamps are server-generated and cannot be supplied by clients. Writes use `RAW` values, validate the existing header row exactly, and return a schema-mismatch error without writing if the tab is missing or differs. Tabs and headers are never created, renamed, or deleted automatically. List-like text columns should be sent as strings.

Append required fields are:

| Tab | Required request fields | Generated ID |
| --- | --- | --- |
| `Event_Enquiries` | `Customer_Name`, `Phone`, `Event_Type` | `Enquiry_ID` |
| `Event_Budgets` | `Event_ID`, `Total_Budget` | `Budget_ID` |
| `Guest_Lists` | `Event_ID`, `Guest_Name` | `Guest_ID` |
| `Vendor_Directory` | `Business_Name`, `Service_Category`, `City` | `Vendor_ID` |
| `Event_Tasks` | `Event_ID`, `Task_Name` | `Task_ID` |
| `Invitation_Records` | `Event_ID`, `Guest_ID`, `Recipient_Name` | `Invitation_ID` |
| `Booking_Records` | `Enquiry_ID`, `Customer_Name`, `Phone`, `Event_Type` | `Booking_ID` |
| `Payment_Records` | `Booking_ID`, `Payment_Type`, `Payment_Amount` | `Payment_ID` |
| `Event_Expenses` | `Event_ID`, `Expense_Category`, `Expense_Description` | `Expense_ID` |
| `Vendor_Quotes` | `Event_ID`, `Vendor_ID`, `Vendor_Name`, `Service_Category`, `Quoted_Amount` | `Quote_ID` |

For retry-safe appends, send a unique `Idempotency-Key` header and reuse it only for the same record. Its hashed cache is memory-only and is cleared by a server restart. Without a key, every accepted append receives a new UUID; similar customer records are not automatically merged because that could discard valid enquiries, guests, or payments.

The project has no existing admin/user authorization middleware. The Sheets routes therefore require the server-only admin bearer token in addition to the existing OAuth session. Do not send that admin token from a public browser frontend; use a trusted backend/administrator client. OAuth tokens remain process-memory-only, so a server restart requires reconnecting. No real spreadsheet write is performed by the automated tests.

## Independent Groq test endpoint

`POST /api/ai/groq-test` accepts the same JSON shape and 1–2000 character message limit as the Gemini test endpoint. It calls Groq independently and returns `{ "success": true, "provider": "groq", "reply": "..." }` when `GROQ_API_KEY` is configured. `GET /api/health` reports Groq's configured status and model without exposing the key. The blueprint route uses Groq automatically as fallback; the independent test route remains unchanged.

## Existing integrations and limits

The separate assistant chat and planning routes continue to use OpenAI. Google Drive OAuth and Google Sheets remain separate from public enquiries. Gmail SMTP is used only by the event enquiry endpoint; there is no database, WhatsApp Business API, vendor availability, payment processing or booking backend.

Latest live check with the configured models (`gemini-3.5-flash-lite` and `openai/gpt-oss-20b`): a minimal Gemini JSON probe returned HTTP 200, but full blueprint generation returned HTTP 503 `UNAVAILABLE`; Google reported that the model was experiencing high demand. Groq strict constrained output returned HTTP 400 `json_validate_failed` with an empty generated body, so the blueprint fallback now uses schema-guided best-effort output plus strict application validation. A subsequent real Groq fallback request returned HTTP 200 and passed validation: five distinct concepts, four structured timeline entries per concept, required services/vendor requirements, and each budget total exactly ₹100,001. Gemini full blueprint generation remains unavailable in this check. Automated tests do not replace a successful live-provider check. Recheck Gemini availability before relying on it as primary. Never expose this unauthenticated demo API publicly without deployment-specific abuse controls, HTTPS and server-side secret storage. Gemini, Groq and OpenAI usage may incur charges.

## Integration and data-storage status

The Google Sheets routes are available to a trusted administrator and require both the server-only admin token and an OAuth session. The public planning UI stores its drafts in browser `LocalStorage`; it does not send guest, budget, task, invitation or enquiry data to the Sheets routes. Do not expose the admin token to make those routes callable from a public page. OAuth tokens currently live only in server-process memory; production use should move them to an encrypted, access-controlled server-side store with rotation and expiry handling.

## Event enquiry email

`POST /api/enquiries` validates the customer and event details, requires an `Idempotency-Key`, writes the enquiry to an AES-256-GCM encrypted local outbox, then sends a notification through Gmail SMTP to the fixed recipient `aseventworks@gmail.com`. The Gmail account configured as `GMAIL_SMTP_USER` is the sender; the customer's address is used only as `Reply-To` when valid. The email includes the enquiry ID, customer contact, event details, budget, requested services, special requirements and server submission time.

Set these server-only variables in the ignored `.env`:

```dotenv
GMAIL_SMTP_USER=your-authorized-gmail-account@gmail.com
GMAIL_SMTP_APP_PASSWORD=your-google-app-password
ENQUIRY_QUEUE_ENCRYPTION_KEY=64-character-hex-or-base64-encoded-32-byte-random-key
```

Use a Google App Password for the authorized sender account (with 2-Step Verification enabled); do not use the account's normal password. Generate the outbox key locally using a trusted secret manager or a cryptographically secure random generator, and keep it backed up separately from the encrypted `data/enquiry-outbox.enc` file. Losing the key makes queued enquiries unreadable. Never put these values in frontend code or logs.

The outbox is written before any email attempt. Temporary SMTP 4xx rejections are retried with bounded backoff (up to three attempts); uncertain SMTP outcomes are retained as `unknown` and are not resent automatically, avoiding duplicate notifications. A saved but undelivered enquiry returns HTTP 202 and the frontend explicitly reports that notification is pending or unconfirmed; HTTP 202 is not displayed as successful email delivery. If encrypted storage is unavailable, the route returns an error and does not claim that the enquiry was accepted. Gmail SMTP acceptance is not proof of inbox receipt.

`GET /api/health` and `GET /api/integrations/status` report the Gmail provider, fixed recipient, configuration presence and missing variable names without returning credential values. These are configuration indicators, not a live SMTP check. There is no public test-email endpoint; a real test email should be sent only after configuring an authorized account and must be clearly labelled.

For a local, no-send SMTP connection check, use `GET http://127.0.0.1:5000/api/diagnostics/smtp` (default port). This diagnostic is available only outside production and only to loopback clients. It uses Nodemailer's `verify()` and returns configuration, reachability, verification status and (on failure) a sanitized error code; it never sends a message.

## Registered API routes

| Method and path | Purpose |
| --- | --- |
| `GET /api/health`, `GET /api/integrations/status` | Provider and integration configuration status. |
| `POST /api/enquiries` | Validates, securely queues and notifies the team about an event enquiry. |
| `POST /api/ai/chat`, `/api/ai/blueprint`, `/api/ai/assist` | Assistant, blueprint and planning requests. |
| `POST /api/ai/gemini-test`, `/api/ai/groq-test` | Independent provider test requests. |
| `GET /api/auth/google`, `/api/auth/google/callback`, `/api/auth/google/status` | Google OAuth authorization and status. |
| `GET /api/google/sheets/status`, `/api/google/sheets/metadata` | Sheets access status and metadata. |
| `GET /api/google/sheets/headers/:sheetName`, `/api/google/sheets/:sheetName` | Sheet headers and paginated records. |
| `POST /api/google/sheets/:sheetName`, `PATCH /api/google/sheets/:sheetName/:recordId` | Append and update validated sheet records. |

Budgets, guests, tasks, invitations, vendor cards/requests and payment/booking UI remain frontend demo features; there are no corresponding registered API routes. There is no separate contact-form route, Gmail API integration or WhatsApp Business webhook/API route.

There is no WhatsApp Business API implementation in this project. The contact links open WhatsApp for the user to review and send a message; they do not send an API message. A Business API implementation would require server-side Meta credentials (phone-number ID, access token, app secret and webhook verify token), configured webhook URL/signature verification, approved templates where required, and delivery status handling. Do not treat the WhatsApp contact link as a connected Business integration.
