import type { NextResponse } from 'next/server';
import { resolveLogoContestViewer } from '@/modules/logo-contest/auth';
import { logoContestService } from '@/modules/logo-contest/service';
import { LogoContestError } from '@/modules/logo-contest/types';
import {
  getContestSlugFromRequest,
  handleLogoContestApiError,
  jsonNoStore,
  parseJsonBody,
} from '../_helpers';

/**
 * Upserts a BCN judge's specialist score (0.0–10.0) for a Round 2 finalist.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const slug = getContestSlugFromRequest(request);
    const viewer = await resolveLogoContestViewer();
    const body = await parseJsonBody(request);

    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      throw new LogoContestError('Dữ liệu đầu vào không hợp lệ', 400, 'VALIDATION_ERROR');
    }

    const result = await logoContestService.upsertBcnScore(
      slug,
      viewer,
      body as Parameters<typeof logoContestService.upsertBcnScore>[2],
    );
    return jsonNoStore({ ok: true, score: result }, 200);
  } catch (error) {
    return handleLogoContestApiError(error, 'Lỗi hệ thống khi chấm điểm Ban Chủ nhiệm');
  }
}
