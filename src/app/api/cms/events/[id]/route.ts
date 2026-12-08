import { NextResponse } from 'next/server';
import {
  handleCmsRouteError,
  parseCmsJsonBody,
  parseCmsPayload,
} from '@/lib/cms/route-helpers';
import { requireEditorOrAdmin } from '@/modules/auth/guards';
import {
  deleteEvent,
  getEventForCms,
  upsertEvent,
} from '@/modules/events/repository';
import { eventPatchSchema } from '@/modules/events/schemas';
import { buildEventCreatedNotification } from '@/modules/notifications/copy';
import { safeEmitNotification } from '@/modules/notifications/service';

/**
 * Fetches full event details (including resources and registrationUrl) for CMS editing.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    await requireEditorOrAdmin();
    const { id } = await context.params;
    const event = await getEventForCms(id);

    if (!event) {
      return NextResponse.json(
        { ok: false, error: 'Không tìm thấy sự kiện' },
        { status: 404 },
      );
    }

    return NextResponse.json(
      { ok: true, event },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return handleCmsRouteError(error, 'Lỗi hệ thống khi tải chi tiết sự kiện CMS');
  }
}

/**
 * Updates an event in the CMS, migrating media buckets when visibility toggles.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const actor = await requireEditorOrAdmin();
    const { id } = await context.params;

    const jsonResult = await parseCmsJsonBody(request);
    if (!jsonResult.ok) {
      return jsonResult.response;
    }

    const parsed = parseCmsPayload(
      eventPatchSchema,
      jsonResult.data,
      'Dữ liệu cập nhật sự kiện không hợp lệ',
    );
    if (!parsed.ok) {
      return parsed.response;
    }

    const previousEvent = await getEventForCms(id);
    const event = await upsertEvent({ ...parsed.data, id }, actor);
    if (
      previousEvent &&
      previousEvent.lifecycleStatus === 'draft' &&
      event.lifecycleStatus !== 'draft'
    ) {
      await safeEmitNotification(
        buildEventCreatedNotification({
          id: event.id,
          slug: event.slug,
          title: event.title,
          visibility: event.visibility,
        }),
      );
    }
    return NextResponse.json({ ok: true, event }, { status: 200 });
  } catch (error) {
    return handleCmsRouteError(error, 'Lỗi hệ thống khi cập nhật sự kiện');
  }
}

/**
 * Deletes an event by ID from the CMS.
 */
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    await requireEditorOrAdmin();
    const { id } = await context.params;
    const deleted = await deleteEvent(id);

    if (!deleted) {
      return NextResponse.json(
        { ok: false, error: 'Không tìm thấy sự kiện' },
        { status: 404 },
      );
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    return handleCmsRouteError(error, 'Lỗi hệ thống khi xóa sự kiện');
  }
}
