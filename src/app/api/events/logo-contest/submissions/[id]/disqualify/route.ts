import type { NextResponse } from 'next/server';
import { resolveLogoContestViewer } from '@/modules/logo-contest/auth';
import { logoContestService } from '@/modules/logo-contest/service';
import { LogoContestError } from '@/modules/logo-contest/types';
import {
  getContestSlugFromRequest,
  handleLogoContestApiError,
  jsonNoStore,
  parseOptionalJsonBody,
  type IdRouteContext,
} from '../../../_helpers';

/**
 * Disqualifies an overdue Round 2 finalist and promotes the next eligible reserve (BCN/Admin).
 */
export async function POST(
  request: Request,
  context: IdRouteContext,
): Promise<NextResponse> {
  try {
    const { id } = await context.params;
    const slug = getContestSlugFromRequest(request);
    const viewer = await resolveLogoContestViewer();
    const body = await parseOptionalJsonBody(request);

    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      throw new LogoContestError('Dữ liệu đầu vào không hợp lệ', 400, 'VALIDATION_ERROR');
    }

    const record = body as Record<string, unknown>;
    if (
      record.promoteSubmissionId !== undefined &&
      typeof record.promoteSubmissionId !== 'string'
    ) {
      throw new LogoContestError('Mã bài dự bị không hợp lệ', 400, 'VALIDATION_ERROR');
    }

    const input =
      record.promoteSubmissionId !== undefined
        ? { promoteSubmissionId: record.promoteSubmissionId }
        : {};

    const result = await logoContestService.disqualifyOverdueFinalist(slug, viewer, id, input);
    return jsonNoStore({ ok: true, ...result }, 200);
  } catch (error) {
    return handleLogoContestApiError(error, 'Lỗi hệ thống khi loại thí sinh quá hạn');
  }
}
