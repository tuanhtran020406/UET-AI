import { getCoreMemberSession } from '@/modules/auth/member-session';
import type { CoreMemberSession } from '@/modules/auth/types';
import {
  getEventBySlugForViewer,
  listEventsForViewer,
  type ListEventsFilter,
} from '@/modules/events/repository';
import type { EventDetailDto, EventSummaryDto } from '@/modules/events/types';

/**
 * Resolves the current member session, returning `null` safely if Supabase env
 * configuration is unavailable during offline builds or local previews.
 */
export async function safeGetCoreMemberSession(): Promise<CoreMemberSession | null> {
  try {
    return await getCoreMemberSession();
  } catch {
    return null;
  }
}

/**
 * Lists visible events for the current viewer, returning `[]` safely when DB/env
 * is unavailable during offline builds or local previews.
 */
export async function safeListEventsForViewer(
  viewer: CoreMemberSession | null,
  filter: ListEventsFilter = {},
): Promise<EventSummaryDto[]> {
  try {
    return await listEventsForViewer(viewer, filter);
  } catch {
    return [];
  }
}

/**
 * Fetches an event detail DTO by slug for the current viewer, returning `null`
 * safely if DB/env is unavailable.
 */
export async function safeGetEventBySlugForViewer(
  slug: string,
  viewer: CoreMemberSession | null,
): Promise<EventDetailDto | null> {
  try {
    return await getEventBySlugForViewer(slug, viewer);
  } catch {
    return null;
  }
}
