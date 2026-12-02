import { cache } from 'react';
import { cachedServerRead } from '@/lib/cache/public-cache';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { getCoreAdminSession, type CoreAdminSession } from '@/modules/admin-auth/session';
import { getCoreMemberSession } from '@/modules/auth/member-session';
import type { CoreMemberSession } from '@/modules/auth/types';
import {
  buildClubMemberDirectory,
  type ClubDirectoryMember,
  type WhitelistDirectorySourceRow,
} from '@/modules/club/member-directory';
import { listActiveOrgMembers } from '@/modules/club/repository';
import {
  getEventBySlugForViewer,
  listEventsForViewer,
  type ListEventsFilter,
} from '@/modules/events/repository';
import type { EventDetailDto, EventSummaryDto } from '@/modules/events/types';

/**
 * Resolves the current member session (deduplicated per React server request so
 * `generateMetadata` + `Page` never verify auth twice).
 */
export const safeGetCoreMemberSession = cache(async (): Promise<CoreMemberSession | null> => {
  try {
    return await getCoreMemberSession();
  } catch {
    return null;
  }
});

/**
 * Resolves the current hidden admin session safely (deduplicated per React server request).
 */
export const safeGetCoreAdminSession = cache(async (): Promise<CoreAdminSession | null> => {
  try {
    return await getCoreAdminSession();
  } catch {
    return null;
  }
});

/**
 * Loads the internal club member directory strictly for authenticated viewers
 * (active/alumni club members or admins). Never returns emails or auth IDs,
 * and returns `[]` without touching the database when `canView` is false.
 */
export async function safeListInternalClubDirectory(
  canView: boolean,
): Promise<ClubDirectoryMember[]> {
  if (!canView) {
    return [];
  }

  try {
    return await cachedServerRead(
      ['internal', 'club-directory'],
      'internal-directory',
      async () => {
        const [orgMembers, whitelistRows] = await Promise.all([
          listActiveOrgMembers(),
          (async (): Promise<WhitelistDirectorySourceRow[]> => {
            try {
              const supabase = createSupabaseAdminClient();
              const { data, error } = await supabase
                .from('members')
                .select('id, full_name, is_bcn, position_label, department, generation')
                .eq('status', 'active')
                .order('full_name', { ascending: true });

              if (error || !Array.isArray(data)) {
                return [];
              }

              return data.map((row) => ({
                id: String(row.id),
                fullName: typeof row.full_name === 'string' ? row.full_name : '',
                isBcn: Boolean(row.is_bcn),
                positionLabel: typeof row.position_label === 'string' ? row.position_label : null,
                department: typeof row.department === 'string' ? row.department : null,
                generation: typeof row.generation === 'string' ? row.generation : null,
              }));
            } catch {
              return [];
            }
          })(),
        ]);

        return buildClubMemberDirectory({
          orgMembers,
          whitelistMembers: whitelistRows,
        });
      },
      300,
    );
  } catch {
    return [];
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

const cachedEventBySlugForViewer = cache(
  async (
    slug: string,
    viewerKey: string,
    viewer: CoreMemberSession | null,
  ): Promise<EventDetailDto | null> => {
    void viewerKey;
    try {
      return await getEventBySlugForViewer(slug, viewer);
    } catch {
      return null;
    }
  },
);

/**
 * Fetches an event detail DTO by slug for the current viewer (deduplicated per
 * server request so `generateMetadata` and `EventDetailPage` share a single DB +
 * Storage round-trip).
 */
export async function safeGetEventBySlugForViewer(
  slug: string,
  viewer: CoreMemberSession | null,
): Promise<EventDetailDto | null> {
  const viewerKey = viewer ? `${viewer.userId}:${viewer.status}:${viewer.role}` : 'guest';
  return cachedEventBySlugForViewer(slug, viewerKey, viewer);
}
