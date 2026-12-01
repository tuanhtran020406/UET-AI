import { z } from 'zod';
import { validateHttpUrl, validateMediaRefOrHttpsUrl } from '@/modules/events/schemas';

const SAFE_LOCAL_ORIGIN = 'https://uet-ai.local';

/**
 * Validates a URL that may be `https://`, `http://`, or a safe relative path `/...`.
 * Rejects protocol-relative URLs (`//...`), `javascript:`, `data:`, control chars, and backslashes.
 */
export function validateRelativeOrHttpUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') {
    return null;
  }

  const trimmed = raw.trim();
  if (!trimmed || /[\x00-\x1f\x7f\\]/.test(trimmed)) {
    return null;
  }

  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
      return null;
    }

    const pathOnly = trimmed.split(/[?#]/)[0] ?? '';
    try {
      const decoded = decodeURIComponent(pathOnly);
      if (decoded.startsWith('//') || decoded.includes('\\')) {
        return null;
      }
      const parsed = new URL(trimmed, SAFE_LOCAL_ORIGIN);
      if (parsed.origin !== SAFE_LOCAL_ORIGIN || parsed.pathname.startsWith('//')) {
        return null;
      }
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
      return null;
    }
  }

  return validateHttpUrl(trimmed);
}

/**
 * Optional/nullable trimmed string that collapses empty strings to `null` while preserving `undefined`.
 */
export function optionalNullableString(maxLength = 1000) {
  return z
    .string()
    .max(maxLength)
    .nullable()
    .optional()
    .transform((val) => {
      if (val === undefined) {
        return undefined;
      }
      if (val === null) {
        return null;
      }
      const trimmed = val.trim();
      return trimmed ? trimmed : null;
    });
}

function createOptionalUrlField(
  validator: (raw: string | null | undefined) => string | null,
  errorMessage: string,
) {
  return z
    .string()
    .nullable()
    .optional()
    .transform((val, ctx) => {
      if (val === undefined) {
        return undefined;
      }
      if (val === null) {
        return null;
      }
      const trimmed = val.trim();
      if (!trimmed) {
        return null;
      }
      const validated = validator(trimmed);
      if (!validated) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: errorMessage,
        });
        return z.NEVER;
      }
      return validated;
    });
}

export function optionalHttpUrlField(
  errorMessage = 'Liên kết phải sử dụng giao thức http:// hoặc https://',
) {
  return createOptionalUrlField(validateHttpUrl, errorMessage);
}

export function optionalRelativeOrHttpUrlField(
  errorMessage = 'Liên kết phải là https://, http:// hoặc đường dẫn nội bộ /...',
) {
  return createOptionalUrlField(validateRelativeOrHttpUrl, errorMessage);
}

export function optionalMediaRefField(errorMessage = 'Đường dẫn ảnh không hợp lệ') {
  return createOptionalUrlField(validateMediaRefOrHttpsUrl, errorMessage);
}
