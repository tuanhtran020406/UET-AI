import type { NextResponse } from 'next/server';
import { resolveLogoContestViewer } from '@/modules/logo-contest/auth';
import { logoContestService } from '@/modules/logo-contest/service';
import {
  getContestSlugFromRequest,
  handleLogoContestApiError,
  jsonNoStore,
  parseJsonBody,
  type IdRouteContext,
} from '../../../../_helpers';

/**
 * Requests a finalist to revise and re-submit their Round 2 supplement (BCN/Admin).
 */
export async function POST(
  request: Request,
  context: IdRouteContext,
): Promise<NextResponse> {
  try {
    const { id } = await context.params;
    const slug = getContestSlugFromRequest(request);
    const viewer = await resolveLogoContestViewer();
    const body = await parseJsonBody(request);
    const submission = await logoContestService.requestSupplementRevision(
      slug,
      viewer,
      id,
      body,
    );
    return jsonNoStore({ ok: true, submission }, 200);
  } catch (error) {
    return handleLogoContestApiError(error, 'Lỗi hệ thống khi yêu cầu bổ sung lại Vòng 2');
  }
}
