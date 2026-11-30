import assert from 'node:assert/strict';
import test from 'node:test';
import { generateGeminiText } from './src/services/gemini.service.js';
import { generateGroqText } from './src/services/groq.service.js';
import { withProviderTimeout } from './src/services/with-provider-timeout.js';

const schema = {
  type: 'object',
  properties: { result: { type: 'string' } },
  required: ['result'],
  additionalProperties: false
};

test('Gemini requests JSON Schema output and returns the model response', async () => {
  let request;
  const reply = await generateGeminiText('Return the result.', {
    responseMimeType: 'application/json',
    responseSchema: schema,
    client: {
      models: {
        generateContent: async value => {
          request = value;
          return { text: '{"result":"ok"}' };
        }
      }
    }
  });
  assert.equal(reply, '{"result":"ok"}');
  assert.equal(request.config.responseJsonSchema, schema);
});

test('Gemini maps 429 without retrying or exposing the provider message', async () => {
  let calls = 0;
  await assert.rejects(
    generateGeminiText('Return the result.', {
      client: {
        models: {
          generateContent: async () => {
            calls += 1;
            throw Object.assign(new Error('private upstream text'), {
              status: 429,
              error: { status: 'RESOURCE_EXHAUSTED', message: 'private upstream text' }
            });
          }
        }
      }
    }),
    error => error.statusCode === 429 && error.code === 'GEMINI_RATE_LIMITED'
  );
  assert.equal(calls, 1);
});

test('Gemini maps 503 and empty replies to safe provider errors', async () => {
  const unavailable = Object.assign(new Error('upstream unavailable'), { status: 503 });
  await assert.rejects(
    generateGeminiText('Return the result.', {
      client: { models: { generateContent: async () => { throw unavailable; } } }
    }),
    error => error.statusCode === 503 && error.code === 'GEMINI_UNAVAILABLE'
  );
  await assert.rejects(
    generateGeminiText('Return the result.', {
      client: { models: { generateContent: async () => ({ text: ' ' }) } }
    }),
    error => error.statusCode === 502 && error.code === 'GEMINI_EMPTY_RESPONSE'
  );
});

test('Groq uses strict JSON Schema and maps 429 without retrying', async () => {
  let request;
  let calls = 0;
  const error = Object.assign(new Error('rate limited'), { status: 429 });
  await assert.rejects(
    generateGroqText('Return the result.', {
      responseSchema: schema,
      client: {
        chat: {
          completions: {
            create: async value => {
              calls += 1;
              request = value;
              throw error;
            }
          }
        }
      }
    }),
    failure => failure.statusCode === 429 && failure.code === 'GROQ_RATE_LIMITED'
  );
  assert.equal(calls, 1);
  assert.equal(request.response_format.type, 'json_schema');
  assert.equal(request.response_format.json_schema.strict, true);
  assert.equal(request.response_format.json_schema.schema, schema);
});

test('Groq maps malformed JSON and empty replies without exposing raw output', async () => {
  const malformed = Object.assign(new Error('invalid generated output'), {
    status: 400,
    body: '{"error":{"code":"json_validate_failed","message":"invalid generated output"}}'
  });
  await assert.rejects(
    generateGroqText('Return JSON.', {
      jsonMode: true,
      client: { chat: { completions: { create: async () => { throw malformed; } } } }
    }),
    error => error.statusCode === 502
      && error.code === 'GROQ_INVALID_RESPONSE'
      && error.providerCode === 'JSON_VALIDATE_FAILED'
  );
  await assert.rejects(
    generateGroqText('Return JSON.', {
      client: {
        chat: {
          completions: {
            create: async () => ({ choices: [{ message: { content: '' } }] })
          }
        }
      }
    }),
    error => error.statusCode === 502 && error.code === 'GROQ_EMPTY_RESPONSE'
  );
});

test('provider timeout aborts the operation and rejects with the supplied error', async () => {
  let signal;
  await assert.rejects(
    withProviderTimeout(
      abortSignal => {
        signal = abortSignal;
        return new Promise(() => {});
      },
      10,
      () => new Error('timeout')
    ),
    /timeout/
  );
  assert.equal(signal.aborted, true);
});

test('Groq service enforces its request timeout and aborts the provider request', async () => {
  let signal;
  await assert.rejects(
    generateGroqText('Return JSON.', {
      requestTimeoutMs: 10,
      totalTimeoutMs: 15,
      client: {
        chat: {
          completions: {
            create: async (_request, options) => {
              signal = options.signal;
              return new Promise(() => {});
            }
          }
        }
      }
    }),
    error => error.statusCode === 504 && error.code === 'GROQ_TIMEOUT'
  );
  assert.equal(signal.aborted, true);
});
