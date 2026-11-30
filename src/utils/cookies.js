export const GOOGLE_DRIVE_SESSION_COOKIE = 'as_event_google_drive_session';

export function readCookie(request, name) {
  const cookieHeader = request.get('cookie') || '';
  for (const part of cookieHeader.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;

    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}
