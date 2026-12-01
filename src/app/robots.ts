import type { MetadataRoute } from 'next';
import { resolvePublicAppUrl } from '@/modules/pages/view-helpers';

/**
 * Generates robots.txt rules disallowing internal/admin/redirect paths and
 * linking to the public sitemap without ever referencing ADMIN_GATE_PATH.
 */
export default function robots(): MetadataRoute.Robots {
  const appUrl = resolvePublicAppUrl();

  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/quan-tri', '/api', '/auth', '/dang-ky', '/events'],
    },
    sitemap: `${appUrl}/sitemap.xml`,
  };
}
