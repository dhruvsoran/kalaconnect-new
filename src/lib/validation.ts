/**
 * Normalise a user-supplied string for storage.
 *
 * MongoDB queries here are built from typed values (never string-concatenated),
 * and React escapes output, so we no longer strip quotes/brackets — that was
 * corrupting normal text ("artisan's" → "artisans"). We still drop angle
 * brackets and control characters and cap the length.
 */
export function sanitizeInput(input: string, maxLength = 1000): string {
  return input
    .replace(/[<>]/g, '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/** Like sanitizeInput but keeps line breaks (descriptions, messages, stories). */
export function sanitizeMultiline(input: string, maxLength = 5000): string {
  return input
    .replace(/[<>]/g, '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r\n?/g, '\n')
    .trim()
    .slice(0, maxLength);
}

export function validateEmail(email: string): boolean {
  if (typeof email !== 'string') return false;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email) && email.length <= 254;
}

export function validateName(name: string): boolean {
  return typeof name === 'string' && name.length >= 1 && name.length <= 100 && !/[<>]/.test(name);
}

export function getClientIp(req: Request): string {
  // Hosting proxies append the real client IP; only the first entry is
  // meaningful, never the whole client-controlled header string.
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.headers.get('x-real-ip') || 'unknown';
}
