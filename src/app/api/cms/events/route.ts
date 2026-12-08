import { NextResponse } from 'next/server';
import {
  handleCmsRouteError,
  parseCmsJsonBody,
  parseCmsPayload,
} from '@/lib/cms/route-helpers';
import { requireEditorOrAdmin } from '@/modules/auth/guards';
import { listEventsForCms, upsertEvent } from '@/modules/events/repository';
import { eventUpsertSchema } from '@/modules/events/schemas';
import { buildEventCreatedNotification } from '@/modules/notifications/copy';
import { safeEmitNotification } from '@/modules/notifications/service';

/**
 * Lists all events (including drafts and click counts) for CMS editors and admins.
 */
export async function GET(): Promise<NextResponse> {
  try {
    await requireEditorOrAdmin();
    const events = await listEventsForCms();
    return NextResponse.json(
      { ok: true, events },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return handleCmsRouteError(error, 'Lỗi hệ thống khi tải danh sách sự kiện CMS');
  }
}

/**
 * Creates a new event in the CMS.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const actor = await requireEditorOrAdmin();
    const jsonResult = await parseCmsJsonBody(request);
    if (!jsonResult.ok) {
      return jsonResult.response;
    }

    const parsed = parseCmsPayload(
      eventUpsertSchema,
      jsonResult.data,
      'Dữ liệu sự kiện không hợp lệ',
    );
    if (!parsed.ok) {
      return parsed.response;
    }

    const event = await upsertEvent(parsed.data, actor);
    if (event.lifecycleStatus !== 'draft') {
      await safeEmitNotification(
        buildEventCreatedNotification({
          id: event.id,
          slug: event.slug,
          title: event.title,
          visibility: event.visibility,
        }),
      );
    }
    return NextResponse.json({ ok: true, event }, { status: 201 });
  } catch (error) {
    return handleCmsRouteError(error, 'Lỗi hệ thống khi tạo sự kiện');
  }
}
