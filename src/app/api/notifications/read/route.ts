import { NextResponse } from 'next/server';
import { safeGetCoreAdminSession, safeGetCoreMemberSession } from '@/modules/pages/data';
import { notificationService } from '@/modules/notifications/service';
import { markNotificationsReadSchema } from '@/modules/notifications/types';

/**
 * Marks one or all visible notifications as read for a signed-in non-locked member.
 */
export async function POST(request: Request): Promise<NextResponse> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Dữ liệu JSON không hợp lệ' },
      { status: 400 },
    );
  }

  const parsed = markNotificationsReadSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Dữ liệu đánh dấu đã đọc không hợp lệ',
      },
      { status: 400 },
    );
  }

  try {
    const [member, admin] = await Promise.all([
      safeGetCoreMemberSession(),
      safeGetCoreAdminSession(),
    ]);
    if (!admin && (!member || member.status === 'locked')) {
      return NextResponse.json(
        { ok: false, error: 'Vui lòng đăng nhập để cập nhật thông báo' },
        { status: 401 },
      );
    }
    if (admin && (!member || member.status === 'locked')) {
      return NextResponse.json({ ok: true, unreadCount: 0 }, { status: 200 });
    }

    const result = await notificationService.markRead(member, parsed.data);
    return NextResponse.json({ ok: true, unreadCount: result.unreadCount }, { status: 200 });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Không thể cập nhật trạng thái thông báo' },
      { status: 500 },
    );
  }
}
