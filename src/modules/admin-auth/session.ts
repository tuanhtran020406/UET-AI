import { createHash } from 'node:crypto';
import { cookies } from 'next/headers';
import { SignJWT, jwtVerify } from 'jose';
import { cachedServerRead } from '@/lib/cache/public-cache';
import { getServerEnv } from '@/lib/env';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export const ADMIN_SESSION_COOKIE_NAME = 'uet_ai_admin_session';
const ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 12;

export type CoreAdminSession = {
  adminId: string;
  username: string;
  isRoot: boolean;
};

/**
 * Derives a short opaque fingerprint of an admin password hash so password resets
 * and Root Recovery immediately invalidate previously issued JWT session cookies.
 */
export function computeAdminSessionFingerprint(passwordHash: string): string {
  return createHash('sha256').update(passwordHash).digest('hex').slice(0, 16);
}

function getSigningKey(secretOverride?: string): Uint8Array {
  const secret = secretOverride ?? getServerEnv().ADMIN_SESSION_SECRET;
  return new TextEncoder().encode(secret);
}

/**
 * Signs a short-lived HS256 JWT for the isolated Hidden Admin Gate session.
 */
export async function createAdminSessionToken(
  payload: CoreAdminSession,
  options?: { expiresIn?: string | number; secret?: string; sessionFingerprint?: string },
): Promise<string> {
  return new SignJWT({
    adminId: payload.adminId,
    username: payload.username,
    isRoot: payload.isRoot,
    ...(options?.sessionFingerprint ? { pwdSig: options.sessionFingerprint } : {}),
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(options?.expiresIn ?? '12h')
    .sign(getSigningKey(options?.secret));
}

async function verifyAdminSessionTokenInternal(
  token: string,
  options?: { secret?: string },
): Promise<{ session: CoreAdminSession; sessionFingerprint: string | null } | null> {
  if (!token) {
    return null;
  }

  try {
    const { payload } = await jwtVerify(token, getSigningKey(options?.secret), {
      algorithms: ['HS256'],
    });

    if (
      typeof payload.adminId !== 'string' ||
      typeof payload.username !== 'string' ||
      typeof payload.isRoot !== 'boolean'
    ) {
      return null;
    }

    return {
      session: {
        adminId: payload.adminId,
        username: payload.username,
        isRoot: payload.isRoot,
      },
      sessionFingerprint: typeof payload.pwdSig === 'string' ? payload.pwdSig : null,
    };
  } catch {
    return null;
  }
}

/**
 * Verifies an admin session JWT and returns its claims, or null when invalid/expired.
 */
export async function verifyAdminSessionToken(
  token: string,
  options?: { secret?: string },
): Promise<CoreAdminSession | null> {
  const verified = await verifyAdminSessionTokenInternal(token, options);
  return verified?.session ?? null;
}

/**
 * Reads and verifies the admin session cookie against live `admin_accounts` state
 * so deactivated, deleted, or password-rotated admin accounts are revoked immediately.
 */
export async function getCoreAdminSession(): Promise<CoreAdminSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }

  const verified = await verifyAdminSessionTokenInternal(token);
  if (!verified) {
    return null;
  }
  const { session: claims, sessionFingerprint } = verified;

  const data = await cachedServerRead(
    ['admin-auth', claims.adminId],
    'admin-auth',
    async () => {
      const supabase = createSupabaseAdminClient();
      const { data: row, error } = await supabase
        .from('admin_accounts')
        .select('id, username, is_root, is_active, password_hash')
        .eq('id', claims.adminId)
        .maybeSingle<{
          id: string;
          username: string;
          is_root: boolean;
          is_active: boolean;
          password_hash: string;
        }>();

      if (error) {
        throw new Error(`Failed to verify admin account session: ${error.message}`);
      }
      return row ?? null;
    },
    300,
  );

  if (!data || !data.is_active) {
    return null;
  }

  if (
    sessionFingerprint &&
    computeAdminSessionFingerprint(data.password_hash) !== sessionFingerprint
  ) {
    return null;
  }

  return {
    adminId: data.id,
    username: data.username,
    isRoot: data.is_root,
  };
}

/**
 * Sets the HttpOnly admin session cookie on the current Next.js response.
 */
export async function setAdminSessionCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: ADMIN_SESSION_TTL_SECONDS,
  });
}

/**
 * Clears the admin session cookie on logout.
 */
export async function clearAdminSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}
