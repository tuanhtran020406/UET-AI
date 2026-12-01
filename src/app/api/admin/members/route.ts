import { NextResponse } from 'next/server';
import {
  handleAdminRouteError,
  listAdminMembers,
  listWhitelistSyncLogs,
  requireAdminApiSession,
} from '@/modules/admin-portal/gate';

/**
 * Lists all club members (including email/role/override metadata) and recent whitelist sync logs
 * strictly for authenticated Hidden Admin Gate administrators.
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
