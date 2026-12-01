import { NextResponse } from 'next/server';
import { parseCmsJsonBody, parseCmsPayload } from '@/lib/cms/route-helpers';
import {
  adminMemberPatchSchema,
  handleAdminRouteError,
  requireAdminApiSession,
  updateAdminMember,
} from '@/modules/admin-portal/gate';

/**
 * Updates a member's role/status overrides, BCN status, position label,
 * or clears manual overrides (`resetOverrides: true`) to follow Google Sheets again.
 */
export async function PATCH(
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
      adminMemberPatchSchema,
      jsonResult.data,
      'Dữ liệu cập nhật thành viên không hợp lệ',
    );
    if (!parsed.ok) {
      return parsed.response;
    }

    const member = await updateAdminMember(id, parsed.data);
    return NextResponse.json({ ok: true, member }, { status: 200 });
  } catch (error) {
    return handleAdminRouteError(error, 'Lỗi hệ thống khi cập nhật thành viên');
  }
}
