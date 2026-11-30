import { generateGeminiText } from '../services/gemini.service.js';
import { generateGroqText } from '../services/groq.service.js';

function validateMessage(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Send a JSON object with a message string.' };
  }
  if (typeof body.message !== 'string') {
    return { error: 'Message must be a string.' };
  }

  const message = body.message.trim();
  if (!message) {
    return { error: 'Message must contain at least one non-whitespace character.' };
  }
  if (message.length > 2_000) {
    return { error: 'Message must be 2000 characters or fewer.' };
  }

  return { message };
}

function createTestHandler(provider, generateText) {
  return async function testProvider(request, response, next) {
    const validated = validateMessage(request.body);
    if (validated.error) {
      response.status(400).json({
        success: false,
        provider,
        code: 'INVALID_MESSAGE',
        error: validated.error
      });
      return;
    }

    try {
      const reply = await generateText(validated.message);
      response.json({ success: true, provider, reply });
    } catch (error) {
      next(error);
    }
  };
}

export const geminiTest = createTestHandler('gemini', generateGeminiText);
export const groqTest = createTestHandler('groq', generateGroqText);
