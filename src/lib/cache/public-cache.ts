import { revalidateTag, unstable_cache } from 'next/cache';

export type PublicCacheTag =
  | 'club-settings'
  | 'org-members'
  | 'faqs'
  | 'partners'
  | 'projects'
  | 'public-events';

export type InternalCacheTag =
  | 'member-auth'
  | 'admin-auth'
  | 'internal-events'
  | 'internal-directory';

export type ServerCacheTag = PublicCacheTag | InternalCacheTag;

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
  return cachedServerRead(keyParts, tag, loader, revalidateSeconds);
}

/**
 * Caches server-only data (such as authenticated internal event lists or verified
 * session lookups) behind an explicit Next.js cache tag. Callers MUST enforce
 * authentication/RBAC before invoking this for internal tags, and MUST invalidate
 * the tag on every mutation.
 */
export async function cachedServerRead<T>(
  keyParts: string[],
  tag: ServerCacheTag,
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
  invalidateServerCache(...tags);
}

/**
 * Invalidates one or more internal/auth server cache tags immediately after mutations
 * (role changes, account locks, whitelist sync, internal event updates).
 */
export function invalidateInternalCache(...tags: InternalCacheTag[]): void {
  invalidateServerCache(...tags);
}

function invalidateServerCache(...tags: ServerCacheTag[]): void {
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
