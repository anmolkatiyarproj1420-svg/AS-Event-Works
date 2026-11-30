import { GoogleGenAI } from '@google/genai';
import { getGeminiConfig } from '../config/env.js';
import { withProviderTimeout } from './with-provider-timeout.js';

const REQUEST_TIMEOUT_MS = 25_000;
const TOTAL_TIMEOUT_MS = 55_000;
const MAX_REPLY_LENGTH = 60_000;
let cachedClient;
let cachedApiKey;

export class GeminiServiceError extends Error {
  constructor(statusCode, code, publicMessage) {
    super(publicMessage);
    this.name = 'GeminiServiceError';
    this.provider = 'gemini';
    this.statusCode = statusCode;
    this.code = code;
    this.publicMessage = publicMessage;
  }
}

function getClient(apiKey) {
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: REQUEST_TIMEOUT_MS,
        retryOptions: {
          attempts: 2,
          initialDelay: 0.5,
          maxDelay: 1.5,
          expBase: 2,
          jitter: 0.25,
          httpStatusCodes: [408, 500, 502, 503, 504]
        }
      }
    });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

function mapProviderError(error) {
  const status = Number(error?.status);
  const errorCode = String(error?.code || '').toUpperCase();
  const errorName = String(error?.name || '').toLowerCase();

  if (
    errorName.includes('timeout')
    || errorName.includes('abort')
    || ['ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT'].includes(errorCode)
    || status === 408
    || status === 504
  ) {
    return new GeminiServiceError(504, 'GEMINI_TIMEOUT', 'Gemini took too long to respond. Please try again.');
  }
  if (status === 429) {
    return new GeminiServiceError(429, 'GEMINI_RATE_LIMITED', 'Gemini is temporarily rate-limiting requests. Please try again shortly.');
  }
  if (status === 503) {
    return new GeminiServiceError(503, 'GEMINI_UNAVAILABLE', 'Gemini is temporarily unavailable. The configured fallback provider may still be used.');
  }
  if ([400, 401, 403].includes(status)) {
    return new GeminiServiceError(502, 'GEMINI_CONFIGURATION_ERROR', 'Gemini rejected the request. Check the server API key and configured model.');
  }
  return new GeminiServiceError(502, 'GEMINI_REQUEST_FAILED', 'Gemini could not complete the request. Please try again shortly.');
}

export async function generateGeminiText(prompt, {
  maxOutputTokens = 512,
  responseMimeType,
  responseSchema,
  systemInstruction = 'You are a helpful event-planning assistant for celebrations in India. Keep the response practical, inclusive, concise, and do not invent real vendors, quotes, bookings, or availability.',
  client: clientOverride,
  totalTimeoutMs = TOTAL_TIMEOUT_MS
} = {}) {
  const { apiKey, configured, model } = getGeminiConfig();
  if (!configured && !clientOverride) {
    throw new GeminiServiceError(503, 'GEMINI_NOT_CONFIGURED', 'Gemini is not configured on the server. Set GEMINI_API_KEY in the server environment.');
  }

  try {
    const response = await withProviderTimeout(
      () => (clientOverride || getClient(apiKey)).models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction,
          maxOutputTokens,
          temperature: 0.6,
          ...(responseMimeType ? { responseMimeType } : {}),
          ...(responseSchema ? { responseJsonSchema: responseSchema } : {})
        }
      }),
      totalTimeoutMs,
      () => new GeminiServiceError(504, 'GEMINI_TIMEOUT', 'Gemini took too long to respond. Please try again.')
    );
    const reply = typeof response.text === 'string' ? response.text.trim() : '';
    if (!reply) {
      throw new GeminiServiceError(502, 'GEMINI_EMPTY_RESPONSE', 'Gemini returned an empty response. Please try again.');
    }
    return reply.slice(0, MAX_REPLY_LENGTH);
  } catch (error) {
    if (error instanceof GeminiServiceError) throw error;
    const mapped = mapProviderError(error);
    mapped.providerStatus = Number(error?.status) || null;
    mapped.providerCode = String(error?.error?.status || error?.code || '').slice(0, 80) || null;
    mapped.providerReason = String(error?.error?.message || error?.message || '')
      .replace(apiKey, '[redacted]')
      .slice(0, 240);
    throw mapped;
  }
}
