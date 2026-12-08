import type { NextResponse } from 'next/server';
import { assertCanParticipate, resolveLogoContestViewer } from '@/modules/logo-contest/auth';
import { MAX_CONTEST_IMAGE_BYTES } from '@/modules/logo-contest/media';
import { logoContestService } from '@/modules/logo-contest/service';
import { LogoContestError } from '@/modules/logo-contest/types';
import {
  assertContentLengthWithin,
  getContestSlugFromRequest,
  handleLogoContestApiError,
  jsonNoStore,
  parseFormDataBody,
  readUploadedFileBuffer,
} from '../_helpers';

/**
 * Creates a new Round 1 logo submission from a `multipart/form-data` payload.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const slug = getContestSlugFromRequest(request);
    const viewer = await resolveLogoContestViewer();
    assertCanParticipate(viewer);
    assertContentLengthWithin(request, MAX_CONTEST_IMAGE_BYTES);
    const formData = await parseFormDataBody(request);

    const titleEntry = formData.get('title');
    const title =
      typeof titleEntry === 'string' && titleEntry.trim().length > 0 ? titleEntry : undefined;

    const fileEntry = formData.get('file') ?? formData.get('image');
    const fileBuffer = await readUploadedFileBuffer(fileEntry, MAX_CONTEST_IMAGE_BYTES);
    if (!fileBuffer || fileBuffer.length === 0) {
      throw new LogoContestError('Vui lòng tải lên tệp ảnh bài dự thi', 400, 'MISSING_FILE');
    }

    const submission = await logoContestService.createSubmission(slug, viewer, {
      ...(title !== undefined ? { title } : {}),
      fileBuffer,
    });

    return jsonNoStore({ ok: true, submission }, 201);
  } catch (error) {
    return handleLogoContestApiError(error, 'Lỗi hệ thống khi nộp bài dự thi');
  }
}
