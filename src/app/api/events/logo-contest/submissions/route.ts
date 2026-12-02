import type { NextResponse } from 'next/server';
import { resolveLogoContestViewer } from '@/modules/logo-contest/auth';
import { logoContestService } from '@/modules/logo-contest/service';
import { LogoContestError } from '@/modules/logo-contest/types';
import {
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
    const formData = await parseFormDataBody(request);

    const titleEntry = formData.get('title');
    if (typeof titleEntry !== 'string' || titleEntry.trim().length === 0) {
      throw new LogoContestError('Vui lòng nhập tiêu đề phương án dự thi', 400, 'MISSING_TITLE');
    }

    const fileEntry = formData.get('file') ?? formData.get('image');
    const fileBuffer = await readUploadedFileBuffer(fileEntry);
    if (!fileBuffer || fileBuffer.length === 0) {
      throw new LogoContestError('Vui lòng tải lên tệp ảnh bài dự thi', 400, 'MISSING_FILE');
    }

    const submission = await logoContestService.createSubmission(slug, viewer, {
      title: titleEntry,
      fileBuffer,
    });

    return jsonNoStore({ ok: true, submission }, 201);
  } catch (error) {
    return handleLogoContestApiError(error, 'Lỗi hệ thống khi nộp bài dự thi');
  }
}
