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
  type IdRouteContext,
} from '../../../_helpers';

/**
 * Uploads the Round 2 finalist's design meaning text and sanitized SVG vector file.
 */
export async function POST(
  request: Request,
  context: IdRouteContext,
): Promise<NextResponse> {
  try {
    const { id } = await context.params;
    const slug = getContestSlugFromRequest(request);
    const viewer = await resolveLogoContestViewer();
    const formData = await parseFormDataBody(request);

    const meaningEntry = formData.get('meaningText');
    if (typeof meaningEntry !== 'string' || meaningEntry.trim().length === 0) {
      throw new LogoContestError(
        'Vui lòng nhập giải thích ý nghĩa thiết kế logo',
        400,
        'MISSING_MEANING_TEXT',
      );
    }

    const svgEntry = formData.get('svg') ?? formData.get('file');
    const svgBuffer = await readUploadedFileBuffer(svgEntry);
    if (!svgBuffer || svgBuffer.length === 0) {
      throw new LogoContestError('Vui lòng tải lên tệp vector SVG hợp lệ', 400, 'MISSING_SVG');
    }

    const submission = await logoContestService.submitR2Supplement(slug, viewer, id, {
      meaningText: meaningEntry,
      svgBuffer,
    });

    return jsonNoStore({ ok: true, submission }, 200);
  } catch (error) {
    return handleLogoContestApiError(error, 'Lỗi hệ thống khi nộp bổ sung Vòng 2');
  }
}
