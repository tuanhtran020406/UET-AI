import type { MetadataRoute } from 'next';
import { safeListEventsForViewer } from '@/modules/pages/data';
import { buildPublicSitemapEntries, resolvePublicAppUrl } from '@/modules/pages/view-helpers';
import { listPublicProjects } from '@/modules/projects/repository';

export const dynamic = 'force-dynamic';

/**
 * Dynamically builds the public sitemap with the 5 top-level public routes,
 * public (`open`/`ended`) events, and published projects.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [publicEvents, projects] = await Promise.all([
    safeListEventsForViewer(null, { visibility: 'public' }),
    listPublicProjects(),
  ]);

  return buildPublicSitemapEntries({
    publicEvents,
    projects,
    appUrl: resolvePublicAppUrl(),
  });
}
