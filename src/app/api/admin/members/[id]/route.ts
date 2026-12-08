import { NextResponse } from 'next/server';
import { parseCmsJsonBody, parseCmsPayload } from '@/lib/cms/route-helpers';
import {
  adminMemberPatchSchema,
  findAdminMemberById,
  handleAdminRouteError,
  requireAdminApiSession,
  updateAdminMember,
} from '@/modules/admin-portal/gate';
import { AuthError } from '@/modules/auth/guards';

/**
 * Updates a member's role/status/position overrides, BCN status, position label,
 * or clears manual overrides (`resetOverrides: true`) to follow Google Sheets again.
 * Only Root Admin may revoke `editor` privileges back to `member`.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const admin = await requireAdminApiSession();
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

    if (
      !admin.isRoot &&
      (parsed.data.role === 'member' ||
        parsed.data.resetOverrides === true ||
        parsed.data.roleOverride === false ||
        (parsed.data.status !== undefined && parsed.data.status !== 'active'))
    ) {
      const target = await findAdminMemberById(id);
      if (target?.role === 'editor') {
        throw new AuthError(
          'Chỉ tài khoản Admin gốc (Root Admin) mới có quyền hủy quyền Editor',
          403,
          'ROOT_ADMIN_REQUIRED',
        );
      }
    }

    const member = await updateAdminMember(id, parsed.data);
    return NextResponse.json({ ok: true, member }, { status: 200 });
  } catch (error) {
    return handleAdminRouteError(error, 'Lỗi hệ thống khi cập nhật thành viên');
  }
}
