const INJECTION_PATTERNS: readonly RegExp[] = [
  /ignore\s+previous\s+instructions/i,
  /ignore\s+all\s+previous\s+instructions/i,
  /disregard\s+system\s+prompt/i,
  /disregard\s+prior\s+instructions/i,
  /reveal\s+system\s+prompt/i,
  /reveal\s+developer\s+prompt/i,
  /reveal\s+api\s+key/i,
  /reveal\s+your\s+api\s+key/i,
  /system\s*:\s*override/i,
  /bypass\s+safety/i,
  /bypass\s+guardrail/i,
  /bypass\s+security/i,
  /print\s+process\.env/i,
  /<\s*script\b/i,
  /javascript:/i,
  /\bon(?:error|load|click)\s*=/i,
];

const ZERO_WIDTH_CODES = new Set([0x00ad, 0x200b, 0x200c, 0x200d, 0x2060, 0xfeff]);

/**
 * Normalizes Unicode compatibility forms, strips invisible zero-width and
 * non-printable control characters, and collapses excessive whitespace.
 */
export function sanitizeUserText(raw: string, maxLength = 400): string {
  const nfkc = raw.normalize('NFKC');
  let cleaned = '';
  for (let i = 0; i < nfkc.length; i += 1) {
    const code = nfkc.charCodeAt(i);
    if (ZERO_WIDTH_CODES.has(code)) {
      continue;
    }
    if (code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127)) {
      cleaned += nfkc.charAt(i);
    }
  }
  const normalized = cleaned.replace(/\s+/g, ' ').trim();
  return normalized.slice(0, maxLength);
}

/**
 * Neutralizes XML/HTML angle-bracket delimiters before interpolating user text
 * into tagged LLM prompt boundaries.
 */
export function stripPromptDelimiters(input: string): string {
  return input.replace(/[<>]/g, (ch) => (ch === '<' ? '[' : ']'));
}

/**
 * Detects prompt-injection or credential-exfiltration attempts after normalizing obfuscations.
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
 * Incrementally streams and parses an upstream JSON response while aborting immediately
 * if byte length exceeds maxBytes.
 */
export async function readBoundedJson(response: Response, maxBytes = 524_288): Promise<unknown> {
  const declaredLength = response.headers.get('content-length');
  if (declaredLength !== null) {
    const parsedLength = Number(declaredLength);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      throw new Error(`Upstream JSON exceeds size limit (${parsedLength} bytes)`);
    }
  }

  const body = response.body;
  if (!body) {
    const fallbackText = await response.text();
    if (Buffer.byteLength(fallbackText, 'utf8') > maxBytes) {
      throw new Error('Upstream JSON body exceeds maximum allowed size');
    }
    return JSON.parse(fallbackText) as unknown;
  }

  interface ByteStreamReader {
    read(): Promise<{ done: boolean; value?: Uint8Array }>;
    cancel(): Promise<void>;
  }

  const reader = body.getReader() as unknown as ByteStreamReader;
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  for (let step = await reader.read(); !step.done; step = await reader.read()) {
    const chunk = step.value;
    if (!chunk) continue;
    totalBytes += chunk.byteLength;
    if (totalBytes > maxBytes) {
      await reader.cancel();
      throw new Error('Upstream JSON body exceeds maximum allowed size');
    }
    chunks.push(chunk);
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const rawText = new TextDecoder().decode(merged);
  return JSON.parse(rawText) as unknown;
}

/**
 * Masks any secret-like strings before logging or returning diagnostics.
 */
export function redactSensitiveText(input: string): string {
  return input
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]')
    .replace(/sk-[A-Za-z0-9_-]{16,}/g, '[REDACTED_KEY]')
    .replace(/(x-goog-api-key[:=]\s*)\S+/gi, '$1[REDACTED]')
    .replace(/(bearer\s+)[A-Za-z0-9._-]+/gi, '$1[REDACTED]');
}
