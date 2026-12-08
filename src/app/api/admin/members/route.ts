import { NextResponse } from 'next/server';
import { parseCmsJsonBody, parseCmsPayload } from '@/lib/cms/route-helpers';
import {
  adminMemberCreateSchema,
  createAdminMember,
  handleAdminRouteError,
  listAdminMembers,
  listWhitelistSyncLogs,
  requireAdminApiSession,
} from '@/modules/admin-portal/gate';

/**
 * Lists all club members (including email/role/override/onboarding metadata) and recent
 * whitelist sync logs strictly for authenticated Hidden Admin Gate administrators.
 */
export async function GET(): Promise<NextResponse> {
  try {
    await requireAdminApiSession();
    const [members, syncLogs] = await Promise.all([
      listAdminMembers(),
      listWhitelistSyncLogs(),
    ]);

    return NextResponse.json(
      { ok: true, members, syncLogs },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return handleAdminRouteError(error, 'Lỗi hệ thống khi tải danh sách thành viên');
  }
}

/**
 * Manually creates a new member record in `members` (kept alongside self-onboarding and
 * Google Sheets sync for quick BCN overrides / early invitations).
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    await requireAdminApiSession();

    const jsonResult = await parseCmsJsonBody(request);
    if (!jsonResult.ok) {
      return jsonResult.response;
    }

    const parsed = parseCmsPayload(
      adminMemberCreateSchema,
      jsonResult.data,
      'Thông tin thành viên mới chưa hợp lệ',
    );
    if (!parsed.ok) {
      return parsed.response;
    }

    const member = await createAdminMember(parsed.data);
    return NextResponse.json({ ok: true, member }, { status: 201 });
  } catch (error) {
    return handleAdminRouteError(error, 'Lỗi hệ thống khi thêm thành viên mới');
  }
}
