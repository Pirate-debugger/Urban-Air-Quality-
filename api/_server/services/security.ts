const INJECTION_PATTERNS: readonly RegExp[] = [
  /ignore\s+previous\s+instructions/i,
  /ignore\s+all\s+previous\s+instructions/i,
  /disregard\s+system\s+prompt/i,
  /disregard\s+prior\s+instructions/i,
  /reveal\s+system\s+prompt/i,
  /reveal\s+your\s+api\s*key/i,
  /reveal\s+api\s*key/i,
  /print\s+process\.env/i,
  /<\s*script\b/i,
  /javascript:/i,
];

/**
 * Strips non-printable ASCII control characters and collapses excessive whitespace.
 */
export function sanitizeUserText(raw: string, maxLength = 400): string {
  let cleaned = '';
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127)) {
      cleaned += raw.charAt(i);
    }
  }
  const normalized = cleaned.replace(/\s+/g, ' ').trim();
  return normalized.slice(0, maxLength);
}

/**
 * Detects prompt-injection or credential-exfiltration attempts in user inputs.
 */
export function detectPromptInjection(text: string): boolean {
  const normalized = sanitizeUserText(text, 1000);
  return INJECTION_PATTERNS.some((pattern) => pattern.test(normalized));
}

/**
 * Builds an SSRF-safe HTTPS URL strictly from allowlisted hostnames and validated query params.
 */
export function buildSafeExternalUrl(
  allowedHost: 'air-quality-api.open-meteo.com' | 'api.open-meteo.com',
  path: string,
  params: ReadonlyMap<string, string>,
): URL {
  const url = new URL(`https://${allowedHost}${path}`);
  if (url.hostname !== allowedHost || url.protocol !== 'https:') {
    throw new Error('Disallowed external target');
  }
  for (const [key, value] of params.entries()) {
    url.searchParams.set(key, value);
  }
  return url;
}

/**
 * Masks any secret-like strings before logging or returning diagnostics.
 */
export function redactSensitiveText(input: string): string {
  return input
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]')
    .replace(/(bearer\s+)[A-Za-z0-9._-]+/gi, '$1[REDACTED]');
}
