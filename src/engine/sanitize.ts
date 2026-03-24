/**
 * Sanitize untrusted strings for safe use in generated JSX / code.
 */

const CONTROL_AND_ZERO_WIDTH = /[\x00-\x1F\x7F\u200B-\u200F\uFEFF]/g;
const TEMPLATE_BRACES = /\{\{|\}\}/g;

/** Strip control chars, zero-width chars, and {{ / }} from a string. Keeps Unicode letters/numbers. */
export function sanitizeForJSX(str: string): string {
  return str.replace(CONTROL_AND_ZERO_WIDTH, '').replace(TEMPLATE_BRACES, '');
}

/** Recursively sanitize every string value in an object, array, or primitive. */
export function sanitizeDeep<T>(value: T, maxDepth = 12): T {
  return sanitizeDeepInternal(value, 0, maxDepth);
}

function sanitizeDeepInternal<T>(value: T, depth: number, maxDepth: number): T {
  if (typeof value === 'string') {
    return sanitizeForJSX(value) as unknown as T;
  }

  if (depth >= maxDepth) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeDeepInternal(item, depth + 1, maxDepth)) as unknown as T;
  }

  if (value !== null && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      result[k] = sanitizeDeepInternal(v, depth + 1, maxDepth);
    }
    return result as T;
  }

  return value;
}
