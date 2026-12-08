import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import {
  INTERNAL_MEDIA_PREFIX,
  createSupabaseStorageAdmin,
  type StorageAdminLike,
} from '@/modules/media/storage';
import { LogoContestError } from '@/modules/logo-contest/types';

export const MAX_CONTEST_IMAGE_BYTES = 10 * 1024 * 1024;
export const MIN_CONTEST_IMAGE_DIMENSION = 1024;
export const MAX_CONTEST_IMAGE_DIMENSION = 1600;

const CONTEST_SLUG_RE = /^[a-z0-9-]+$/;

export type ValidatedLogoImage = {
  buffer: Buffer;
  width: number;
  height: number;
  contentType: 'image/webp';
};

function looksLikeSvgPayload(input: Buffer): boolean {
  const head = input
    .subarray(0, 512)
    .toString('utf8')
    .replace(/^\uFEFF/, '')
    .trimStart()
    .toLowerCase();
  return (
    head.startsWith('<svg') ||
    head.startsWith('<!doctype svg') ||
    (head.startsWith('<?xml') && head.includes('<svg'))
  );
}

export function assertValidContestSlug(contestSlug: string): string {
  const trimmed = contestSlug.trim();
  if (!CONTEST_SLUG_RE.test(trimmed)) {
    throw new LogoContestError('Slug cuộc thi không hợp lệ', 400, 'INVALID_CONTEST_SLUG');
  }
  return trimmed;
}

/**
 * Validates a raster logo image (PNG/JPEG, <= 10MB, non-zero dimensions)
 * and re-encodes it to EXIF-free WebP clamped to <= 1600px on the longest side.
 */
export async function validateAndProcessLogoImage(buffer: Buffer): Promise<ValidatedLogoImage> {
  if (!Buffer.isBuffer(buffer) || buffer.byteLength === 0) {
    throw new LogoContestError('Tệp hình ảnh trống hoặc không hợp lệ', 400, 'EMPTY_FILE');
  }

  if (buffer.byteLength > MAX_CONTEST_IMAGE_BYTES) {
    throw new LogoContestError('Kích thước ảnh vượt quá giới hạn 10MB', 400, 'FILE_TOO_LARGE');
  }

  if (looksLikeSvgPayload(buffer)) {
    throw new LogoContestError(
      'Ảnh xem trước phải là PNG hoặc JPEG, không chấp nhận SVG',
      400,
      'SVG_NOT_ALLOWED',
    );
  }

  let metadata: sharp.Metadata;
  try {
    metadata = await sharp(buffer).metadata();
  } catch {
    throw new LogoContestError('Tệp tải lên không phải hình ảnh hợp lệ', 400, 'INVALID_IMAGE');
  }

  if (metadata.format === 'svg') {
    throw new LogoContestError(
      'Ảnh xem trước phải là PNG hoặc JPEG, không chấp nhận SVG',
      400,
      'SVG_NOT_ALLOWED',
    );
  }

  if (metadata.format !== 'png' && metadata.format !== 'jpeg') {
    throw new LogoContestError(
      'Định dạng ảnh không được hỗ trợ (chỉ chấp nhận PNG hoặc JPEG)',
      400,
      'UNSUPPORTED_IMAGE_FORMAT',
    );
  }

  const rawWidth = metadata.width ?? 0;
  const rawHeight = metadata.height ?? 0;
  if (rawWidth <= 0 || rawHeight <= 0) {
    throw new LogoContestError('Không thể xác định kích thước ảnh hợp lệ', 400, 'INVALID_IMAGE');
  }

  let output: { data: Buffer; info: sharp.OutputInfo };
  try {
    output = await sharp(buffer)
      .rotate()
      .resize(MAX_CONTEST_IMAGE_DIMENSION, MAX_CONTEST_IMAGE_DIMENSION, {
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 90 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw new LogoContestError('Tệp hình ảnh bị hỏng hoặc không thể xử lý', 400, 'INVALID_IMAGE');
  }

  return {
    buffer: output.data,
    width: output.info.width,
    height: output.info.height,
    contentType: 'image/webp',
  };
}

/**
 * Validates/processes a PNG/JPEG logo image and uploads EXIF-free WebP
 * to `internal-media` using a random UUID filename for strict anonymity.
 */
export async function uploadLogoContestImage(
  params: { contestSlug: string; fileBuffer: Buffer },
  storage?: StorageAdminLike,
): Promise<{ storedRef: string; width: number; height: number }> {
  const contestSlug = assertValidContestSlug(params.contestSlug);
  const processed = await validateAndProcessLogoImage(params.fileBuffer);
  const path = `logo-contest/${contestSlug}/images/${randomUUID()}.webp`;
  const client = storage ?? createSupabaseStorageAdmin();

  const { error } = await client.from('internal-media').upload(path, processed.buffer, {
    contentType: processed.contentType,
    cacheControl: '3600',
    upsert: false,
  });

  if (error) {
    throw new Error(`Không thể tải ảnh logo lên Supabase Storage: ${error.message}`);
  }

  return {
    storedRef: `${INTERNAL_MEDIA_PREFIX}${path}`,
    width: processed.width,
    height: processed.height,
  };
}
