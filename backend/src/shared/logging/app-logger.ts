const SENSITIVE_KEY_PATTERN =
  /pass(word)?|secret|token|authorization|cookie|csrf|server_?key|signature_?key|account_?number|health_?note|credit|card|cvv|pin|nonce|ciphertext|auth_?tag/i;

const INLINE_SECRET_PATTERNS: ReadonlyArray<{ pattern: RegExp; replacement: string }> = [
  { pattern: /scrypt\$\d+\$\d+\$\d+\$[0-9a-f]+\$[0-9a-f]+/gi, replacement: '[REDACTED_HASH]' },
  { pattern: /health:v\d+:[^\s'"]+/gi, replacement: '[REDACTED_HEALTH]' },
  { pattern: /payout:v\d+:[^\s'"]+/gi, replacement: '[REDACTED_PAYOUT]' },
  { pattern: /\b(?:Basic|Bearer)\s+[A-Za-z0-9+/=._-]+/gi, replacement: '[REDACTED_AUTH]' },
  { pattern: /\b(?:SB-)?Mid-server-[A-Za-z0-9._~-]+/g, replacement: '[REDACTED_MIDTRANS_KEY]' },
  { pattern: /\bre_[A-Za-z0-9_]{12,}\b/g, replacement: '[REDACTED_RESEND_KEY]' },
  { pattern: /([?&](?:token|access_token|reset_token)=)[^&\s'"]+/gi, replacement: '$1[REDACTED_TOKEN]' },
];

export function redactString(input: string): string {
  let result = input;
  for (const rule of INLINE_SECRET_PATTERNS) {
    result = result.replace(rule.pattern, rule.replacement);
  }
  return result;
}

export function redactSensitive(value: unknown, depth = 0, seen = new WeakSet<object>()): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return redactString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (depth >= 6) return '[MAX_DEPTH]';

  if (value instanceof Error) {
    const errObj = value as Error & { code?: unknown; status?: unknown };
    return {
      name: value.name,
      message: redactString(value.message),
      ...(typeof errObj.code === 'string' ? { code: errObj.code } : {}),
      ...(value.stack ? { stack: redactString(value.stack) } : {}),
    };
  }

  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => redactSensitive(item, depth + 1, seen));
  }

  if (typeof value === 'object') {
    if (seen.has(value)) return '[CIRCULAR]';
    seen.add(value);
    const output: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        output[key] = '[REDACTED]';
      } else {
        output[key] = redactSensitive(entry, depth + 1, seen);
      }
    }
    return output;
  }

  return String(value);
}

type LogLevel = 'info' | 'warn' | 'error';

function emit(level: LogLevel, context: string, message: string, meta?: Record<string, unknown>) {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    context,
    message: redactString(message),
    ...(meta ? { meta: redactSensitive(meta) } : {}),
  };
  const line = `${JSON.stringify(payload)}\n`;
  if (level === 'error') process.stderr.write(line);
  else process.stdout.write(line);
}

export const appLogger = {
  info(context: string, message: string, meta?: Record<string, unknown>) {
    emit('info', context, message, meta);
  },
  warn(context: string, message: string, meta?: Record<string, unknown>) {
    emit('warn', context, message, meta);
  },
  error(context: string, message: string, meta?: Record<string, unknown>) {
    emit('error', context, message, meta);
  },
};
