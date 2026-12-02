import { revalidateTag, unstable_cache } from 'next/cache';

export type PublicCacheTag =
  | 'club-settings'
  | 'org-members'
  | 'faqs'
  | 'partners'
  | 'projects'
  | 'public-events';

const DEFAULT_REVALIDATE_SECONDS = 300;

/**
 * Caches strictly public, viewer-independent reads using Next.js Data Cache (`unstable_cache`).
 * Automatically falls back to direct execution in Vitest or outside a Next.js cache store.
 */
export async function cachedPublicRead<T>(
  keyParts: string[],
  tag: PublicCacheTag,
  loader: () => Promise<T>,
  revalidateSeconds: number = DEFAULT_REVALIDATE_SECONDS,
): Promise<T> {
  if (process.env.VITEST) {
    return loader();
  }

  try {
    const cachedFn = unstable_cache(loader, keyParts, {
      tags: [tag],
      revalidate: revalidateSeconds,
    });
    return await cachedFn();
  } catch {
    return loader();
  }
}

/**
 * Invalidates one or more public cache tags immediately after CMS mutations.
 * Safe no-op when invoked outside a Next.js request context (e.g., unit tests/scripts).
 */
export function invalidatePublicCache(...tags: PublicCacheTag[]): void {
  if (process.env.VITEST) {
    return;
  }

  for (const tag of tags) {
    try {
      revalidateTag(tag);
    } catch {
      // Ignore outside Next.js runtime store
    }
  }
}
