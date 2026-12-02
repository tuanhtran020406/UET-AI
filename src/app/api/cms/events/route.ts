import { NextResponse } from 'next/server';
import { AuthError, requireEditorOrAdmin } from '@/modules/auth/guards';
import {
  EventConflictError,
  EventValidationError,
  listEventsForCms,
  upsertEvent,
} from '@/modules/events/repository';
import { eventUpsertSchema } from '@/modules/events/schemas';
import { buildEventCreatedNotification } from '@/modules/notifications/copy';
import { safeEmitNotification } from '@/modules/notifications/service';

function handleCmsError(error: unknown, fallbackMessage: string): NextResponse {
  if (error instanceof AuthError) {
    return NextResponse.json(
      { ok: false, error: error.message, code: error.code },
      { status: error.status },
    );
  }
  if (error instanceof EventValidationError) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }
  if (error instanceof EventConflictError) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 409 });
  }
  return NextResponse.json({ ok: false, error: fallbackMessage }, { status: 500 });
}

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
    return handleCmsError(error, 'Lỗi hệ thống khi tải danh sách sự kiện CMS');
  }
}

/**
 * Creates a new event in the CMS.
 */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const actor = await requireEditorOrAdmin();

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { ok: false, error: 'Dữ liệu JSON không hợp lệ' },
        { status: 400 },
      );
    }

    const parsed = eventUpsertSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: parsed.error.issues[0]?.message ?? 'Dữ liệu sự kiện không hợp lệ',
          issues: parsed.error.issues,
        },
        { status: 400 },
      );
    }

    const event = await upsertEvent(parsed.data, actor);
    if (event.lifecycleStatus !== 'draft') {
      void safeEmitNotification(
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
    return handleCmsError(error, 'Lỗi hệ thống khi tạo sự kiện');
  }
}
