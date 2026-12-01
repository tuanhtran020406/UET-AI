import { NextResponse } from 'next/server';
import { AuthError, requireEditorOrAdmin } from '@/modules/auth/guards';
import { MAX_MEDIA_UPLOAD_BYTES, MediaValidationError } from '@/modules/media/compress';
import {
  uploadMediaAsset,
  validateMediaFolder,
  validateMediaVisibility,
} from '@/modules/media/storage';

function isUploadFile(value: FormDataEntryValue | null): value is File {
  return (
    value !== null &&
    typeof value === 'object' &&
    'arrayBuffer' in value &&
    typeof value.arrayBuffer === 'function'
  );
}

/**
 * Compresses an uploaded image to WebP and stores it in `public-media` or `internal-media`.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    await requireEditorOrAdmin();

    const formData = await request.formData();
    const file = formData.get('file');
    const rawFolder = formData.get('folder');
    const rawVisibility = formData.get('visibility');

    if (!isUploadFile(file)) {
      throw new MediaValidationError('Thiếu tệp hình ảnh tải lên', 'MISSING_FILE');
    }

    if (typeof rawFolder !== 'string') {
      throw new MediaValidationError('Thư mục lưu trữ không hợp lệ', 'INVALID_FOLDER');
    }
    const folder = validateMediaFolder(rawFolder.trim());

    if (typeof rawVisibility !== 'string') {
      throw new MediaValidationError('Chế độ hiển thị không hợp lệ', 'INVALID_VISIBILITY');
    }
    const visibility = validateMediaVisibility(rawVisibility.trim());

    if (file.size > MAX_MEDIA_UPLOAD_BYTES) {
      throw new MediaValidationError('Kích thước ảnh vượt quá giới hạn 10MB', 'FILE_TOO_LARGE');
    }

    const fileBuffer = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadMediaAsset({
      fileBuffer,
      folder,
      visibility,
    });

    return NextResponse.json(
      {
        ok: true,
        storedValue: uploaded.storedValue,
        publicUrl: uploaded.publicUrl,
        bucket: uploaded.ref.bucket,
        path: uploaded.ref.path,
        width: uploaded.width,
        height: uploaded.height,
      },
      { status: 200 },
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { ok: false, error: error.message, code: error.code },
        { status: error.status },
      );
    }

    if (error instanceof MediaValidationError) {
      return NextResponse.json(
        { ok: false, error: error.message, code: error.code },
        { status: error.status },
      );
    }

    return NextResponse.json(
      { ok: false, error: 'Lỗi hệ thống khi tải ảnh lên' },
      { status: 500 },
    );
  }
}
