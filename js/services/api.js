export async function testGemini(message, { apiBaseUrl = '', signal } = {}) {
  if (typeof message !== 'string' || !message.trim()) {
    throw new TypeError('Message must contain at least one non-whitespace character.');
  }
  if (message.trim().length > 2_000) {
    throw new RangeError('Message must be 2000 characters or fewer.');
  }

  const baseUrl = apiBaseUrl.trim().replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}/api/ai/gemini-test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: message.trim() }),
    signal
  });

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error('The backend returned an unreadable response.');
  }
  if (!response.ok || payload?.success !== true) {
    const error = new Error(typeof payload?.error === 'string' ? payload.error : 'The Gemini request failed.');
    error.status = response.status;
    error.code = typeof payload?.code === 'string' ? payload.code : 'GEMINI_REQUEST_FAILED';
    throw error;
  }
  return payload;
}
