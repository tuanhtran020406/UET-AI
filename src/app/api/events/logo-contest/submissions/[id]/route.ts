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
  type IdRouteContext,
} from '../../_helpers';

/**
 * Updates an unapproved Round 1 submission owned by the active member.
 */
export async function PATCH(
  request: Request,
  context: IdRouteContext,
): Promise<NextResponse> {
  try {
    const { id } = await context.params;
    const slug = getContestSlugFromRequest(request);
    const viewer = await resolveLogoContestViewer();
    assertCanParticipate(viewer);
    assertContentLengthWithin(request, MAX_CONTEST_IMAGE_BYTES);
    const formData = await parseFormDataBody(request);

    const titleEntry = formData.get('title');
    const title = typeof titleEntry === 'string' ? titleEntry : undefined;

    const fileEntry = formData.get('file') ?? formData.get('image');
    const rawBuffer = await readUploadedFileBuffer(fileEntry, MAX_CONTEST_IMAGE_BYTES);
    const fileBuffer = rawBuffer && rawBuffer.length > 0 ? rawBuffer : undefined;

    if (title === undefined && fileBuffer === undefined) {
      throw new LogoContestError(
        'Vui lòng cung cấp tiêu đề hoặc tệp ảnh mới để cập nhật',
        400,
        'VALIDATION_ERROR',
      );
    }

    const submission = await logoContestService.updateSubmission(slug, viewer, id, {
      ...(title !== undefined ? { title } : {}),
      ...(fileBuffer !== undefined ? { fileBuffer } : {}),
    });

    return jsonNoStore({ ok: true, submission }, 200);
  } catch (error) {
    return handleLogoContestApiError(error, 'Lỗi hệ thống khi cập nhật bài dự thi');
  }
}

/**
 * Soft-deletes (withdraws) a Round 1 submission owned by the active member.
 */
export async function DELETE(
  request: Request,
  context: IdRouteContext,
): Promise<NextResponse> {
  try {
    const { id } = await context.params;
    const slug = getContestSlugFromRequest(request);
    const viewer = await resolveLogoContestViewer();
    await logoContestService.deleteSubmission(slug, viewer, id);
    return jsonNoStore({ ok: true }, 200);
  } catch (error) {
    return handleLogoContestApiError(error, 'Lỗi hệ thống khi rút bài dự thi');
  }
}
