import type { NextResponse } from 'next/server';
import { resolveLogoContestViewer } from '@/modules/logo-contest/auth';
import { logoContestService } from '@/modules/logo-contest/service';
import {
  getContestSlugFromRequest,
  handleLogoContestApiError,
  jsonNoStore,
  parseJsonBody,
} from './_helpers';

/**
 * Loads the phase-aware, anonymity-enforced workspace for the Logo Contest.
 */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    const slug = getContestSlugFromRequest(request);
    const viewer = await resolveLogoContestViewer();
    const workspace = await logoContestService.getWorkspace(slug, viewer);
    return jsonNoStore({ ok: true, workspace }, 200);
  } catch (error) {
    return handleLogoContestApiError(error, 'Lỗi hệ thống khi tải dữ liệu cuộc thi Logo');
  }
}

/**
 * Updates contest configuration metadata (BCN or Admin only).
 */
export async function PATCH(request: Request): Promise<NextResponse> {
  try {
    const slug = getContestSlugFromRequest(request);
    const viewer = await resolveLogoContestViewer();
    const body = await parseJsonBody(request);
    const contest = await logoContestService.updateConfig(slug, viewer, body);
    return jsonNoStore({ ok: true, contest }, 200);
  } catch (error) {
    return handleLogoContestApiError(error, 'Lỗi hệ thống khi cập nhật cấu hình cuộc thi');
  }
}
