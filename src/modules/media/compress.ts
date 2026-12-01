import sharp from 'sharp';

export const MAX_MEDIA_UPLOAD_BYTES = 10 * 1024 * 1024;
export const DEFAULT_MAX_WIDTH = 1600;
export const DEFAULT_WEBP_QUALITY = 82;

const ALLOWED_IMAGE_FORMATS = new Set(['jpeg', 'png', 'webp', 'avif', 'gif']);

/**
 * Validation error thrown for unsafe, oversized, or unsupported media uploads (`400`).
 */
export class MediaValidationError extends Error {
  readonly status = 400 as const;
  readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = 'MediaValidationError';
    this.code = code;
  }
}

export type CompressImageOptions = {
  maxWidth?: number;
  quality?: number;
};

export type CompressedImageResult = {
  buffer: Buffer;
  width: number;
  height: number;
  contentType: 'image/webp';
};

function looksLikeSvgPayload(input: Buffer): boolean {
  const head = input.subarray(0, 512).toString('utf8').trimStart().toLowerCase();
  return head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'));
}

/**
 * Validates an image buffer (<= 10MB, safe raster format, strictly rejects SVG)
 * and compresses it to WebP with EXIF auto-orientation and max-width clamping.
 */
export async function compressImageToWebp(
  input: Buffer,
  options: CompressImageOptions = {},
): Promise<CompressedImageResult> {
  if (!Buffer.isBuffer(input) || input.byteLength === 0) {
    throw new MediaValidationError('Tệp hình ảnh trống hoặc không hợp lệ', 'EMPTY_FILE');
  }

  if (input.byteLength > MAX_MEDIA_UPLOAD_BYTES) {
    throw new MediaValidationError('Kích thước ảnh vượt quá giới hạn 10MB', 'FILE_TOO_LARGE');
  }

  if (looksLikeSvgPayload(input)) {
    throw new MediaValidationError('Không hỗ trợ định dạng SVG vì lý do bảo mật', 'SVG_NOT_ALLOWED');
  }

  const maxWidth = options.maxWidth ?? DEFAULT_MAX_WIDTH;
  if (!Number.isInteger(maxWidth) || maxWidth <= 0) {
    throw new MediaValidationError('Chiều rộng tối đa không hợp lệ', 'INVALID_MAX_WIDTH');
  }

  const quality = options.quality ?? DEFAULT_WEBP_QUALITY;
  if (!Number.isInteger(quality) || quality < 1 || quality > 100) {
    throw new MediaValidationError('Chất lượng nén WebP không hợp lệ', 'INVALID_QUALITY');
  }

  let format: string | undefined;
  try {
    const metadata = await sharp(input).metadata();
    format = metadata.format;
  } catch {
    throw new MediaValidationError('Tệp tải lên không phải hình ảnh hợp lệ', 'INVALID_IMAGE');
  }

  if (format === 'svg') {
    throw new MediaValidationError('Không hỗ trợ định dạng SVG vì lý do bảo mật', 'SVG_NOT_ALLOWED');
  }

  if (!format || !ALLOWED_IMAGE_FORMATS.has(format)) {
    throw new MediaValidationError(
      'Định dạng ảnh không được hỗ trợ (chỉ chấp nhận JPEG, PNG, WebP, AVIF, GIF)',
      'UNSUPPORTED_IMAGE_FORMAT',
    );
  }

  try {
    const { data, info } = await sharp(input)
      .rotate()
      .resize({ width: maxWidth, withoutEnlargement: true })
      .webp({ quality })
      .toBuffer({ resolveWithObject: true });

    return {
      buffer: data,
      width: info.width,
      height: info.height,
      contentType: 'image/webp',
    };
  } catch {
    throw new MediaValidationError('Tệp hình ảnh bị hỏng hoặc không thể giải mã', 'INVALID_IMAGE');
  }
}
