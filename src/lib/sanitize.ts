/* Redaction helpers. Everything copied from logs or error text passes through
   here first so tokens, keys, emails and signed query strings never leak. */

const RULES: [RegExp, string][] = [
  // JWTs
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}\b/g, '[REDACTED_JWT]'],
  // Signed query parameters
  [/([?&](?:token|key|api_key|apikey|secret|sig|signature|code|password|auth)=)[^&\s"']+/gi, '$1[REDACTED]'],
  // Bearer / Basic credentials (before key=value so the scheme word stays readable)
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{6,}/gi, '$1 [REDACTED]'],
  // key=value / key: value pairs for sensitive names
  [/(\b(?:token|api[_-]?key|apikey|secret|password|passwd|authorization|auth[_-]?token|access[_-]?token|refresh[_-]?token|session|cookie|set-cookie|x-auth-token)\b\s*[:=]\s*)(["']?)(?!Bearer\b|Basic\b|\[REDACTED)[^\s"',;]+/gi, '$1$2[REDACTED]'],
  // Emails
  [/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[REDACTED_EMAIL]'],
  // Long opaque tokens / keys (32+ chars of base64url-ish text)
  [/\b[A-Za-z0-9_-]{32,}\b/g, '[REDACTED_TOKEN]'],
];

export function sanitizeText(input: string): string {
  let out = String(input ?? '');
  for (const [pattern, replacement] of RULES) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function sanitizeLogLines(lines: string[]): string[] {
  return lines.map((line) => sanitizeText(line));
}

/** Replace control characters so pasted provider text cannot break layout. */
export function stripControlChars(input: string, keepNewlines = true): string {
  const re = keepNewlines ? /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g;
  return input.replace(re, '');
}
