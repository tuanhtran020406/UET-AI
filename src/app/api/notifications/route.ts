import { NextResponse } from 'next/server';
import { safeGetCoreAdminSession, safeGetCoreMemberSession } from '@/modules/pages/data';
import { notificationService } from '@/modules/notifications/service';

/**
 * Returns visible portal notifications for signed-in members or admins (401 for guests).
 */
export async function GET(): Promise<NextResponse> {
  try {
    const [member, admin] = await Promise.all([
      safeGetCoreMemberSession(),
      safeGetCoreAdminSession(),
    ]);
    if (!admin && (!member || member.status === 'locked')) {
      return NextResponse.json(
        { ok: false, error: 'Vui lòng đăng nhập để xem thông báo' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const result = await notificationService.listForViewer(member, undefined, {
      isAdmin: Boolean(admin),
    });
    return NextResponse.json(
      { ok: true, ...result },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Không thể tải thông báo' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
