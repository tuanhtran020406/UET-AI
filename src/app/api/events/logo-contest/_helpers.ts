import { NextResponse } from 'next/server';
import { DEFAULT_CONTEST_SLUG, LogoContestError } from '@/modules/logo-contest/types';

const CONTEST_SLUG_PATTERN = /^[a-z0-9-]+$/;

/**
 * Next.js 15 dynamic route context with an `[id]` route parameter.
 */
export type IdRouteContext = {
  params: Promise<{ id: string }>;
};

/**
 * Serializes a JSON response with `Cache-Control: no-store` to prevent caching of contest state.
 */
export function jsonNoStore(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

/**
 * Maps domain `LogoContestError` instances and unexpected failures to consistent JSON error responses.
 */
export function handleLogoContestApiError(
  error: unknown,
  fallbackMessage: string,
): NextResponse {
  if (error instanceof LogoContestError) {
    return jsonNoStore(
      { ok: false, error: error.message, code: error.code },
      error.status,
    );
  }

  if (process.env.NODE_ENV !== 'test') {
    console.error('[logo-contest-api]', error);
  }

  return jsonNoStore({ ok: false, error: fallbackMessage }, 500);
}

/**
 * Parses a required JSON request body, raising a 400 `INVALID_JSON` error on malformed input.
 */
export async function parseJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new LogoContestError('Dữ liệu JSON không hợp lệ', 400, 'INVALID_JSON');
  }
}

/**
 * Parses an optional JSON request body, returning `{}` when the request body is empty.
 */
export async function parseOptionalJsonBody(request: Request): Promise<unknown> {
  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    throw new LogoContestError('Dữ liệu JSON không hợp lệ', 400, 'INVALID_JSON');
  }

  if (rawText.trim().length === 0) {
    return {};
  }

  try {
    return JSON.parse(rawText) as unknown;
  } catch {
    throw new LogoContestError('Dữ liệu JSON không hợp lệ', 400, 'INVALID_JSON');
  }
}

function getFileSize(entry: unknown): number | null {
  if (
    typeof entry === 'object' &&
    entry !== null &&
    'size' in entry &&
    typeof (entry as { size: unknown }).size === 'number'
  ) {
    return (entry as { size: number }).size;
  }
  return null;
}

const MULTIPART_OVERHEAD_BYTES = 256 * 1024;

/**
 * Rejects oversized multipart requests via `Content-Length` before buffering the stream in RAM.
 */
export function assertContentLengthWithin(request: Request, maxBytes: number): void {
  const header = request.headers.get('content-length');
  if (!header) {
    return;
  }
  const length = Number(header);
  if (Number.isFinite(length) && length > maxBytes + MULTIPART_OVERHEAD_BYTES) {
    throw new LogoContestError('Kích thước tệp tải lên vượt quá giới hạn cho phép', 400, 'FILE_TOO_LARGE');
  }
}

/**
 * Parses a `multipart/form-data` request body, raising a 400 error on invalid payloads.
 */
export async function parseFormDataBody(request: Request): Promise<FormData> {
  try {
    return await request.formData();
  } catch {
    throw new LogoContestError('Dữ liệu biểu mẫu không hợp lệ', 400, 'INVALID_FORM_DATA');
  }
}

function hasArrayBufferMethod(
  value: unknown,
): value is { arrayBuffer: () => Promise<ArrayBuffer> } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'arrayBuffer' in value &&
    typeof value.arrayBuffer === 'function'
  );
}

/**
 * Reads an uploaded `FormDataEntryValue` into a Node `Buffer` when a binary Blob/File is present,
 * enforcing `maxBytes` before buffering into RAM when `entry.size` is known.
 */
export async function readUploadedFileBuffer(
  entry: FormDataEntryValue | null,
  maxBytes?: number,
): Promise<Buffer | null> {
  if (entry === null || typeof entry === 'string') {
    return null;
  }

  if (maxBytes !== undefined) {
    const size = getFileSize(entry);
    if (size !== null && size > maxBytes) {
      throw new LogoContestError(
        'Kích thước tệp tải lên vượt quá giới hạn cho phép',
        400,
        'FILE_TOO_LARGE',
      );
    }
  }

  if (entry instanceof Blob || hasArrayBufferMethod(entry)) {
    const arrayBuffer = await entry.arrayBuffer();
    if (maxBytes !== undefined && arrayBuffer.byteLength > maxBytes) {
      throw new LogoContestError(
        'Kích thước tệp tải lên vượt quá giới hạn cho phép',
        400,
        'FILE_TOO_LARGE',
      );
    }
    return Buffer.from(arrayBuffer);
  }

  return null;
}

/**
 * Resolves the target contest slug from `?slug=...` when valid, falling back to `DEFAULT_CONTEST_SLUG`.
 */
export function getContestSlugFromRequest(request: Request): string {
  try {
    const url = new URL(request.url, 'http://localhost');
    const slug = url.searchParams.get('slug');
    if (slug && CONTEST_SLUG_PATTERN.test(slug)) {
      return slug;
    }
  } catch {
    // Ignore malformed URL and fall back to default contest slug.
  }
  return DEFAULT_CONTEST_SLUG;
}
