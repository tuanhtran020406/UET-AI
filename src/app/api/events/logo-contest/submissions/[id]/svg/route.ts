import { NextResponse } from 'next/server';
import { resolveLogoContestViewer } from '@/modules/logo-contest/auth';
import { logoContestService } from '@/modules/logo-contest/service';
import {
  getContestSlugFromRequest,
  handleLogoContestApiError,
  type IdRouteContext,
} from '../../../_helpers';

/**
 * Streams a Round 2 submission's sanitized SVG as an attachment-only octet-stream download (BCN/Admin).
 */
export async function GET(
  request: Request,
  context: IdRouteContext,
): Promise<NextResponse> {
  try {
    const { id } = await context.params;
    const slug = getContestSlugFromRequest(request);
    const viewer = await resolveLogoContestViewer();
    const { buffer, filename } = await logoContestService.downloadSubmissionSvg(
      slug,
      viewer,
      id,
    );

    const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, '_') || 'submission.svg';

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${safeFilename}"`,
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': 'sandbox',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    return handleLogoContestApiError(error, 'Lỗi hệ thống khi tải xuống tệp SVG');
  }
}
