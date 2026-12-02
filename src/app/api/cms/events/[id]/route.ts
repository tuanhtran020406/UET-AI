import { NextResponse } from 'next/server';
import { AuthError, requireEditorOrAdmin } from '@/modules/auth/guards';
import {
  EventConflictError,
  EventNotFoundError,
  EventValidationError,
  deleteEvent,
  getEventForCms,
  upsertEvent,
} from '@/modules/events/repository';
import { eventPatchSchema } from '@/modules/events/schemas';
import { buildEventCreatedNotification } from '@/modules/notifications/copy';
import { safeEmitNotification } from '@/modules/notifications/service';

function handleCmsEventIdError(error: unknown, fallbackMessage: string): NextResponse {
  if (error instanceof AuthError) {
    return NextResponse.json(
      { ok: false, error: error.message, code: error.code },
      { status: error.status },
    );
  }
  if (error instanceof EventValidationError) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }
  if (error instanceof EventNotFoundError) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 404 });
  }
  if (error instanceof EventConflictError) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 409 });
  }
  return NextResponse.json({ ok: false, error: fallbackMessage }, { status: 500 });
}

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
    return handleCmsEventIdError(error, 'Lỗi hệ thống khi tải chi tiết sự kiện CMS');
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

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { ok: false, error: 'Dữ liệu JSON không hợp lệ' },
        { status: 400 },
      );
    }

    const parsed = eventPatchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: parsed.error.issues[0]?.message ?? 'Dữ liệu cập nhật sự kiện không hợp lệ',
          issues: parsed.error.issues,
        },
        { status: 400 },
      );
    }

    const previousEvent = await getEventForCms(id);
    const event = await upsertEvent({ ...parsed.data, id }, actor);
    if (
      previousEvent &&
      previousEvent.lifecycleStatus === 'draft' &&
      event.lifecycleStatus !== 'draft'
    ) {
      void safeEmitNotification(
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
    return handleCmsEventIdError(error, 'Lỗi hệ thống khi cập nhật sự kiện');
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
    return handleCmsEventIdError(error, 'Lỗi hệ thống khi xóa sự kiện');
  }
}
