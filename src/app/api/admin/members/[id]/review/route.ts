import { NextResponse } from 'next/server';
import { parseCmsJsonBody, parseCmsPayload } from '@/lib/cms/route-helpers';
import {
  adminProfileReviewSchema,
  handleAdminRouteError,
  requireAdminApiSession,
  reviewAdminMemberProfile,
} from '@/modules/admin-portal/gate';

/**
 * Approves or rejects a member's pending profile supplement/edit request.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    await requireAdminApiSession();
    const { id } = await context.params;

    const jsonResult = await parseCmsJsonBody(request);
    if (!jsonResult.ok) {
      return jsonResult.response;
    }

    const parsed = parseCmsPayload(
      adminProfileReviewSchema,
      jsonResult.data,
      'Dữ liệu duyệt hồ sơ không hợp lệ',
    );
    if (!parsed.ok) {
      return parsed.response;
    }

    const member = await reviewAdminMemberProfile(id, parsed.data);
    return NextResponse.json({ ok: true, member }, { status: 200 });
  } catch (error) {
    return handleAdminRouteError(error, 'Lỗi hệ thống khi duyệt hồ sơ thành viên');
  }
}
