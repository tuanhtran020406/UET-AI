const SAFE_ORIGIN = 'https://uet-ai.local';

/**
 * Sanitizes a post-login `next` redirect target to prevent open redirects.
 * Only relative application paths beginning with a single `/` are accepted;
 * external URLs, protocol-relative paths, backslash tricks, control characters,
 * and blank inputs fall back to `'/'`.
 */
export function sanitizeNextPath(input: string | null | undefined): string {
  if (typeof input !== 'string' || /[\x00-\x1f\x7f]/.test(input)) {
    return '/';
  }

  const trimmed = input.trim();
  if (!trimmed || !trimmed.startsWith('/')) {
    return '/';
  }

  if (trimmed.startsWith('//') || trimmed.startsWith('/\\') || trimmed.includes('\\')) {
    return '/';
  }

  const pathOnly = trimmed.split(/[?#]/)[0] ?? '';
  try {
    const decodedPath = decodeURIComponent(pathOnly);
    if (decodedPath.startsWith('//') || decodedPath.includes('\\')) {
      return '/';
    }
  } catch {
    return '/';
  }

  try {
    const parsed = new URL(trimmed, SAFE_ORIGIN);
    if (
      parsed.origin !== SAFE_ORIGIN ||
      !parsed.pathname.startsWith('/') ||
      parsed.pathname.startsWith('//')
    ) {
      return '/';
    }
  } catch {
    return '/';
  }

  return trimmed;
}
