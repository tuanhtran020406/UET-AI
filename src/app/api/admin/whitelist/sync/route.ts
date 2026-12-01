import { NextResponse } from 'next/server';
import { AuthError, requireAdmin } from '@/modules/auth/guards';
import {
  createSupabaseWhitelistSyncDeps,
  syncWhitelist,
} from '@/modules/whitelist-sync/sync-service';

/**
 * Triggers an immediate Google Sheets whitelist synchronization for an authenticated Admin.
 */
export async function POST(): Promise<NextResponse> {
  try {
    const admin = await requireAdmin();
    const deps = createSupabaseWhitelistSyncDeps();
    const result = await syncWhitelist(deps, {
      triggeredBy: 'manual',
      adminId: admin.adminId,
    });

    if (!result.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: result.errorMessage ?? 'Đồng bộ whitelist thất bại',
          result,
        },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true, result }, { status: 200 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { ok: false, error: error.message, code: error.code },
        { status: error.status },
      );
    }

    return NextResponse.json(
      { ok: false, error: 'Lỗi hệ thống khi đồng bộ danh sách thành viên' },
      { status: 500 },
    );
  }
}
