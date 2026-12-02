import type { NextResponse } from 'next/server';
import { resolveLogoContestViewer } from '@/modules/logo-contest/auth';
import { logoContestService } from '@/modules/logo-contest/service';
import {
  getContestSlugFromRequest,
  handleLogoContestApiError,
  jsonNoStore,
  parseJsonBody,
} from '../_helpers';

/**
 * Casts or toggles a member/BCN vote in the active voting phase (R1, R2, or final tiebreak).
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const slug = getContestSlugFromRequest(request);
    const viewer = await resolveLogoContestViewer();
    const body = await parseJsonBody(request);
    const result = await logoContestService.castOrToggleVote(slug, viewer, body);
    return jsonNoStore({ ok: true, ...result }, 200);
  } catch (error) {
    return handleLogoContestApiError(error, 'Lỗi hệ thống khi ghi nhận bình chọn');
  }
}
