export function errorHandler(error, _request, response, next) {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (
    ['GeminiServiceError', 'GroqServiceError', 'BlueprintGenerationError', 'GoogleOAuthServiceError', 'GoogleSheetsServiceError', 'EnquiryServiceError'].includes(error?.name)
    && Number.isInteger(error.statusCode)
  ) {
    const body = {
      success: false,
      provider: error.provider || 'gemini',
      code: error.code,
      error: error.publicMessage
    };
    if (error.publicDetails) body.details = error.publicDetails;
    response.status(error.statusCode).json(body);
    return;
  }

  if (error?.type === 'entity.too.large') {
    response.status(413).json({ error: 'Request body is too large.' });
    return;
  }
  if (error instanceof SyntaxError && 'body' in error) {
    response.status(400).json({ error: 'Request body must be valid JSON.' });
    return;
  }

  console.error('Unhandled server error.', { name: error?.name || 'Error' });
  response.status(500).json({ error: 'The server could not complete this request.' });
}
