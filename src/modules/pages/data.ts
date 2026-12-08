import { cache } from 'react';
import { cachedServerRead } from '@/lib/cache/public-cache';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { getCoreAdminSession, type CoreAdminSession } from '@/modules/admin-auth/session';
import { resolveSafeAdminGateSegment } from '@/modules/admin-portal/gate';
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
    const admin = await safeGetCoreAdminSession();
    if (admin) {
      return null;
    }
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

export type SiteHeaderAdminContext = {
  username: string;
  isRoot: boolean;
  dashboardHref: string;
};

/**
 * Resolves verified Hidden Admin Gate header display info (including the hidden gate
 * dashboard URL strictly for authenticated admins). Returns `null` for non-admin visitors.
 */
export const safeGetSiteHeaderAdminContext = cache(
  async (): Promise<SiteHeaderAdminContext | null> => {
    const admin = await safeGetCoreAdminSession();
    if (!admin) {
      return null;
    }
    return {
      username: admin.username,
      isRoot: admin.isRoot,
      dashboardHref: `/${resolveSafeAdminGateSegment()}/dashboard`,
    };
  },
);

export type ClubMemberPickOption = {
  id: string;
  fullName: string;
  department: string | null;
  positionLabel: string | null;
  cohortClassMajor: string | null;
  school: string | null;
  bio: string | null;
  isBcn: boolean;
};

/**
 * Lists active club members (email-free) for CMS quick selection when linking
 * org-chart highlights or avatars without duplicating member records manually.
 */
export async function safeListActiveClubMemberSummaries(): Promise<ClubMemberPickOption[]> {
  try {
    const supabase = createSupabaseAdminClient();
    const rows: Array<Record<string, unknown>> = [];
    const PAGE_SIZE = 1000;

    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await supabase
        .from('members')
        .select('id, full_name, department, position_label, cohort_class_major, school, bio, is_bcn')
        .eq('status', 'active')
        .order('full_name', { ascending: true })
        .order('id', { ascending: true })
        .range(from, from + PAGE_SIZE - 1);

      if (error || !Array.isArray(data)) {
        return [];
      }
      rows.push(...(data as Array<Record<string, unknown>>));
      if (data.length < PAGE_SIZE) {
        break;
      }
    }

    return rows
      .map((row) => ({
        id: String(row.id),
        fullName: typeof row.full_name === 'string' ? row.full_name.trim() : '',
        department: typeof row.department === 'string' ? row.department : null,
        positionLabel: typeof row.position_label === 'string' ? row.position_label : null,
        cohortClassMajor:
          typeof row.cohort_class_major === 'string' ? row.cohort_class_major : null,
        school: typeof row.school === 'string' ? row.school : null,
        bio: typeof row.bio === 'string' ? row.bio : null,
        isBcn: Boolean(row.is_bcn),
      }))
      .filter((item) => item.fullName.length > 0);
  } catch {
    return [];
  }
}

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
              const rows: Array<Record<string, unknown>> = [];
              const PAGE_SIZE = 1000;

              for (let from = 0; ; from += PAGE_SIZE) {
                const { data, error } = await supabase
                  .from('members')
                  .select(
                    'id, full_name, is_bcn, position_label, department, generation, cohort_class_major, school, bio',
                  )
                  .eq('status', 'active')
                  .order('full_name', { ascending: true })
                  .order('id', { ascending: true })
                  .range(from, from + PAGE_SIZE - 1);

                if (error || !Array.isArray(data)) {
                  return [];
                }
                rows.push(...(data as Array<Record<string, unknown>>));
                if (data.length < PAGE_SIZE) {
                  break;
                }
              }

              return rows.map((row) => ({
                id: String(row.id),
                fullName: typeof row.full_name === 'string' ? row.full_name : '',
                isBcn: Boolean(row.is_bcn),
                positionLabel: typeof row.position_label === 'string' ? row.position_label : null,
                department: typeof row.department === 'string' ? row.department : null,
                generation: typeof row.generation === 'string' ? row.generation : null,
                cohortClassMajor:
                  typeof row.cohort_class_major === 'string' ? row.cohort_class_major : null,
                school: typeof row.school === 'string' ? row.school : null,
                bio: typeof row.bio === 'string' ? row.bio : null,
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
