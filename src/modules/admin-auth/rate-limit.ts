export type RateLimitStatus = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

export interface LoginRateLimiter {
  check(key: string): RateLimitStatus;
  recordFailure(key: string): RateLimitStatus;
  reset(key: string): void;
}

type RateLimitEntry = {
  attempts: number;
  windowStart: number;
  blockedUntil: number | null;
};

const DEFAULT_MAX_ATTEMPTS = 5;
const DEFAULT_WINDOW_MS = 15 * 60 * 1000;
const DEFAULT_BLOCK_DURATION_MS = 15 * 60 * 1000;
const DEFAULT_MAX_ENTRIES = 5000;

/**
 * Creates a bounded in-memory sliding-block rate limiter for admin login attempts.
 */
// shortcut: single-instance in-memory Map (account-level locking stops IP rotation, use Postgres/Redis if horizontal scaling)
export function createInMemoryRateLimiter(options?: {
  maxAttempts?: number;
  windowMs?: number;
  blockDurationMs?: number;
  maxEntries?: number;
  now?: () => number;
}): LoginRateLimiter {
  const maxAttempts = options?.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const windowMs = options?.windowMs ?? DEFAULT_WINDOW_MS;
  const blockDurationMs = options?.blockDurationMs ?? DEFAULT_BLOCK_DURATION_MS;
  const maxEntries = Math.max(10, options?.maxEntries ?? DEFAULT_MAX_ENTRIES);
  const now = options?.now ?? (() => Date.now());

  const entries = new Map<string, RateLimitEntry>();

  function isEntryExpired(entry: RateLimitEntry, currentTime: number): boolean {
    if (entry.blockedUntil !== null) {
      return currentTime >= entry.blockedUntil;
    }
    return currentTime - entry.windowStart >= windowMs;
  }

  function sweepExpired(currentTime: number): void {
    for (const [k, entry] of entries) {
      if (isEntryExpired(entry, currentTime)) {
        entries.delete(k);
      }
    }
  }

  function getActiveEntry(key: string, currentTime: number): RateLimitEntry | null {
    const entry = entries.get(key);
    if (!entry) {
      return null;
    }

    if (isEntryExpired(entry, currentTime)) {
      entries.delete(key);
      return null;
    }

    return entry;
  }

  return {
    check(key) {
      const currentTime = now();
      const entry = getActiveEntry(key, currentTime);
      if (!entry) {
        return { allowed: true, remaining: maxAttempts, retryAfterSeconds: 0 };
      }

      if (entry.blockedUntil !== null && currentTime < entry.blockedUntil) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.max(1, Math.ceil((entry.blockedUntil - currentTime) / 1000)),
        };
      }

      const remaining = Math.max(0, maxAttempts - entry.attempts);
      return {
        allowed: remaining > 0,
        remaining,
        retryAfterSeconds: 0,
      };
    },

    recordFailure(key) {
      const currentTime = now();
      let entry = getActiveEntry(key, currentTime);
      if (!entry) {
        if (entries.size >= maxEntries) {
          sweepExpired(currentTime);
        }
        while (entries.size >= maxEntries) {
          const oldestKey = entries.keys().next().value;
          if (oldestKey === undefined) break;
          entries.delete(oldestKey);
        }
        entry = {
          attempts: 0,
          windowStart: currentTime,
          blockedUntil: null,
        };
      }

      entry.attempts += 1;
      if (entry.attempts >= maxAttempts) {
        entry.blockedUntil = currentTime + blockDurationMs;
      }

      entries.set(key, entry);

      if (entry.blockedUntil !== null) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.max(1, Math.ceil((entry.blockedUntil - currentTime) / 1000)),
        };
      }

      return {
        allowed: true,
        remaining: Math.max(0, maxAttempts - entry.attempts),
        retryAfterSeconds: 0,
      };
    },

    reset(key) {
      entries.delete(key);
    },
  };
}
