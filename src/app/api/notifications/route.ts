import { NextResponse } from 'next/server';
import { safeGetCoreMemberSession } from '@/modules/pages/data';
import { notificationService } from '@/modules/notifications/service';

/**
 * Returns visible portal notifications for the current viewer (guest, alumni, or active member).
 */
export async function GET(): Promise<NextResponse> {
  try {
    const member = await safeGetCoreMemberSession();
    const result = await notificationService.listForViewer(member);
    return NextResponse.json(
      { ok: true, ...result },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json(
      {
        ok: true,
        viewerType: 'guest' as const,
        notifications: [],
        unreadCount: 0,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
