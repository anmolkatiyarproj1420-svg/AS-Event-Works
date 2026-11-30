import Groq from 'groq-sdk';
import { getGroqConfig } from '../config/env.js';
import { withProviderTimeout } from './with-provider-timeout.js';

const REQUEST_TIMEOUT_MS = 30_000;
const TOTAL_TIMEOUT_MS = 35_000;
const MAX_PROMPT_LENGTH = 16_000;
const MAX_REPLY_LENGTH = 60_000;
let cachedClient;
let cachedApiKey;

function getProviderErrorCode(error) {
  const directCode = error?.error?.code || error?.code;
  if (directCode) return String(directCode).toUpperCase();
  if (typeof error?.body === 'string') {
    try {
      return String(JSON.parse(error.body)?.error?.code || '').toUpperCase();
    } catch {
      return '';
    }
  }
  return '';
}

export class GroqServiceError extends Error {
  constructor(statusCode, code, publicMessage) {
    super(publicMessage);
    this.name = 'GroqServiceError';
    this.provider = 'groq';
    this.statusCode = statusCode;
    this.code = code;
    this.publicMessage = publicMessage;
  }
}

function getClient(apiKey) {
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new Groq({
      apiKey,
      timeout: REQUEST_TIMEOUT_MS,
      maxRetries: 0
    });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

function mapProviderError(error) {
  const status = Number(error?.status);
  const errorCode = getProviderErrorCode(error);
  const errorName = String(error?.name || '').toLowerCase();

  if (
    errorName.includes('timeout')
    || errorName.includes('abort')
    || ['ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT'].includes(errorCode)
    || status === 408
    || status === 504
  ) {
    return new GroqServiceError(504, 'GROQ_TIMEOUT', 'Groq took too long to respond. Please try again.');
  }
  if (status === 429) {
    return new GroqServiceError(429, 'GROQ_RATE_LIMITED', 'Groq is temporarily rate-limiting requests. Please try again shortly.');
  }
  if (status === 402) {
    return new GroqServiceError(503, 'GROQ_QUOTA_EXCEEDED', 'Groq quota is unavailable. Check the server account and try again later.');
  }
  if (status === 503) {
    return new GroqServiceError(503, 'GROQ_UNAVAILABLE', 'Groq is temporarily unavailable. Please try again shortly.');
  }
  if (status === 400 && errorCode === 'JSON_VALIDATE_FAILED') {
    return new GroqServiceError(502, 'GROQ_INVALID_RESPONSE', 'Groq could not produce output matching the requested JSON format.');
  }
  if ([400, 401, 403].includes(status)) {
    return new GroqServiceError(502, 'GROQ_CONFIGURATION_ERROR', 'Groq rejected the request. Check the server API key and configured model.');
  }
  return new GroqServiceError(502, 'GROQ_REQUEST_FAILED', 'Groq could not complete the request. Please try again shortly.');
}

export async function generateGroqText(prompt, {
  maxOutputTokens = 512,
  jsonMode = false,
  responseSchema,
  responseSchemaStrict = true,
  systemInstruction = 'You are a helpful event-planning assistant for celebrations in India. Keep the response practical, inclusive, concise, and do not invent real vendors, quotes, bookings, or availability.',
  client: clientOverride,
  requestTimeoutMs = REQUEST_TIMEOUT_MS,
  totalTimeoutMs = TOTAL_TIMEOUT_MS
} = {}) {
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.trim().length > MAX_PROMPT_LENGTH) {
    throw new GroqServiceError(400, 'INVALID_MESSAGE', 'Message must contain 1 to 16000 characters.');
  }

  const { apiKey, configured, model } = getGroqConfig();
  if (!configured && !clientOverride) {
    throw new GroqServiceError(503, 'GROQ_NOT_CONFIGURED', 'Groq is not configured on the server. Set GROQ_API_KEY in the server environment.');
  }

  try {
    const response = await withProviderTimeout(
      signal => (clientOverride || getClient(apiKey)).chat.completions.create({
        model,
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: prompt.trim() }
        ],
        max_completion_tokens: maxOutputTokens,
        temperature: 0.6,
        ...(responseSchema ? {
          response_format: {
            type: 'json_schema',
            json_schema: {
              name: 'event_blueprint',
              strict: responseSchemaStrict,
              schema: responseSchema
            }
          }
        } : jsonMode ? { response_format: { type: 'json_object' } } : {})
      }, {
        timeout: requestTimeoutMs,
        signal,
        maxRetries: 0
      }),
      totalTimeoutMs,
      () => new GroqServiceError(504, 'GROQ_TIMEOUT', 'Groq took too long to respond. Please try again.')
    );
    const reply = response.choices?.[0]?.message?.content;
    if (typeof reply !== 'string' || !reply.trim()) {
      throw new GroqServiceError(502, 'GROQ_EMPTY_RESPONSE', 'Groq returned an empty response. Please try again.');
    }
    return reply.trim().slice(0, MAX_REPLY_LENGTH);
  } catch (error) {
    if (error instanceof GroqServiceError) throw error;
    const mapped = mapProviderError(error);
    mapped.providerStatus = Number(error?.status) || null;
    mapped.providerCode = getProviderErrorCode(error).slice(0, 80) || null;
    mapped.providerReason = String(error?.message || '').replace(apiKey, '[redacted]').slice(0, 240);
    throw mapped;
  }
}
