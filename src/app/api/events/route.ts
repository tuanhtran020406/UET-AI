import { NextResponse } from 'next/server';
import { getCoreMemberSession } from '@/modules/auth/member-session';
import { listEventsForViewer, type ListEventsFilter } from '@/modules/events/repository';

/**
 * Lists published events visible to the current viewer (guest, alumni, or active member).
 */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    const viewer = await getCoreMemberSession();
    const { searchParams } = new URL(request.url);

    const filter: ListEventsFilter = {};
    const visibility = searchParams.get('visibility');
    if (visibility === 'public' || visibility === 'internal') {
      filter.visibility = visibility;
    }

    const statusParam = searchParams.get('lifecycleStatus') ?? searchParams.get('status');
    if (statusParam === 'open' || statusParam === 'ended') {
      filter.lifecycleStatus = statusParam;
    }

    if (searchParams.get('featured') === 'true') {
      filter.featuredOnly = true;
    }

    const eventType = searchParams.get('eventType') ?? searchParams.get('type');
    if (eventType?.trim()) {
      filter.eventType = eventType.trim();
    }

    const tag = searchParams.get('tag');
    if (tag?.trim()) {
      filter.tag = tag.trim();
    }

    const search = searchParams.get('search') ?? searchParams.get('q');
    if (search?.trim()) {
      filter.search = search.trim();
    }

    const events = await listEventsForViewer(viewer, filter);
    return NextResponse.json(
      { ok: true, events },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Lỗi hệ thống khi tải danh sách sự kiện' },
      { status: 500 },
    );
  }
}
