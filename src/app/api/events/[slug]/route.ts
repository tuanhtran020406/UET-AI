import { NextResponse } from 'next/server';
import { getCoreMemberSession } from '@/modules/auth/member-session';
import { getEventBySlugForViewer } from '@/modules/events/repository';

/**
 * Fetches event details by slug for the current viewer, returning 404 for drafts
 * or internal events accessed without an authorized member session.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
): Promise<NextResponse> {
  try {
    const { slug } = await context.params;
    const viewer = await getCoreMemberSession();
    const event = await getEventBySlugForViewer(slug, viewer);

    if (!event) {
      return NextResponse.json(
        { ok: false, error: 'Không tìm thấy sự kiện' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    return NextResponse.json(
      { ok: true, event },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Lỗi hệ thống khi tải chi tiết sự kiện' },
      { status: 500 },
    );
  }
}
