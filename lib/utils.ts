import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Sanitizes raw API / JSON error payloads into concise, human-readable text
 * so raw SDK JSON blobs never appear in toasts or chat bubbles.
 */
export function formatErrorMessage(raw: unknown): string {
  if (!raw) return 'An unexpected error occurred. Please try again.';
  let msg = typeof raw === 'string' ? raw : raw instanceof Error ? raw.message : String(raw);
  msg = msg.trim();

  // Extract embedded JSON error objects like: got status: UNAVAILABLE. {"error":{"code":503,"message":"..."}}
  const jsonStart = msg.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(msg.slice(jsonStart));
      const inner = parsed?.error?.message || parsed?.message;
      const code = parsed?.error?.code || parsed?.code;
      if (typeof inner === 'string' && inner.trim()) {
        if (code === 503 || /high demand|unavailable|overloaded/i.test(inner)) {
          return 'The selected model is experiencing high demand. Please retry or switch models.';
        }
        if (code === 429 || /rate limit|quota/i.test(inner)) {
          return 'Rate limit reached. Please wait a moment before trying again.';
        }
        if (code === 401 || code === 403 || /api key|unauthorized/i.test(inner)) {
          return 'Authentication failed. Check your API key in Settings → Connections.';
        }
        return inner.trim();
      }
    } catch {
      // Fall through to string cleanup
    }
  }

  // Strip noisy SDK prefixes
  msg = msg.replace(/^(Error:\s*)+/i, '').replace(/^got status:\s*[A-Z_]+\.\s*/i, '');
  if (msg.length > 200) {
    msg = `${msg.slice(0, 197).trim()}...`;
  }
  return msg || 'An unexpected error occurred. Please try again.';
}
