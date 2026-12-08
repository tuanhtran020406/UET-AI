import type { NextResponse } from 'next/server';
import { assertCanParticipate, resolveLogoContestViewer } from '@/modules/logo-contest/auth';
import { MAX_CONTEST_SVG_BYTES } from '@/modules/logo-contest/media';
import { logoContestService } from '@/modules/logo-contest/service';
import { LogoContestError } from '@/modules/logo-contest/types';
import {
  assertContentLengthWithin,
  getContestSlugFromRequest,
  handleLogoContestApiError,
  jsonNoStore,
  parseFormDataBody,
  parseJsonBody,
  readUploadedFileBuffer,
  type IdRouteContext,
} from '../../../_helpers';

/**
 * Saves the Round 2 finalist's design meaning description (and optional SVG file if provided).
 */
export async function POST(
  request: Request,
  context: IdRouteContext,
): Promise<NextResponse> {
  try {
    const { id } = await context.params;
    const slug = getContestSlugFromRequest(request);
    const viewer = await resolveLogoContestViewer();
    assertCanParticipate(viewer);

    const contentType = request.headers.get('content-type') ?? '';
    let meaningText = '';
    let svgBuffer: Buffer | null = null;

    if (contentType.includes('application/json')) {
      const json = (await parseJsonBody(request)) as Record<string, unknown> | null;
      if (json && typeof json === 'object' && typeof json.meaningText === 'string') {
        meaningText = json.meaningText;
      }
    } else {
      assertContentLengthWithin(request, MAX_CONTEST_SVG_BYTES);
      const formData = await parseFormDataBody(request);
      const meaningEntry = formData.get('meaningText');
      if (typeof meaningEntry === 'string') {
        meaningText = meaningEntry;
      }
      const svgEntry = formData.get('svg') ?? formData.get('file');
      svgBuffer = await readUploadedFileBuffer(svgEntry, MAX_CONTEST_SVG_BYTES);
    }

    if (meaningText.trim().length === 0) {
      throw new LogoContestError(
        'Vui lòng nhập giải thích ý nghĩa thiết kế logo',
        400,
        'MISSING_MEANING_TEXT',
      );
    }

    const submission = await logoContestService.submitR2Supplement(slug, viewer, id, {
      meaningText,
      ...(svgBuffer && svgBuffer.length > 0 ? { svgBuffer } : {}),
    });

    return jsonNoStore({ ok: true, submission }, 200);
  } catch (error) {
    return handleLogoContestApiError(error, 'Lỗi hệ thống khi nộp bổ sung Vòng 2');
  }
}
