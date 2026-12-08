import { cookies } from 'next/headers';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { cachedServerRead, invalidateInternalCache } from '@/lib/cache/public-cache';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  WHITELIST_REJECT_MESSAGE,
  parsePendingMemberProfile,
  type CoreMemberSession,
  type MemberRole,
  type MemberStatus,
  type PendingMemberProfile,
  type ProfileReviewStatus,
} from '@/modules/auth/types';

const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function getSupabaseJwks(supabaseUrl: string): ReturnType<typeof createRemoteJWKSet> {
  const normalizedBase = supabaseUrl.trim().replace(/\/+$/, '');
  const existing = jwksCache.get(normalizedBase);
  if (existing) {
    return existing;
  }
  const jwks = createRemoteJWKSet(new URL(`${normalizedBase}/auth/v1/.well-known/jwks.json`));
  jwksCache.set(normalizedBase, jwks);
  return jwks;
}

/**
 * Extracts the Supabase `access_token` JWT from `@supabase/ssr` cookies
 * (supporting both single and chunked `.0`/`.1` cookies and `base64-` encoding).
 */
export function extractSupabaseAccessTokenFromCookies(
  allCookies: ReadonlyArray<{ name: string; value: string }>,
  supabaseUrl: string,
): string | null {
  let projectRef: string;
  try {
    projectRef = new URL(supabaseUrl).hostname.split('.')[0] ?? '';
  } catch {
    return null;
  }
  if (!projectRef) {
    return null;
  }

  const baseKey = `sb-${projectRef}-auth-token`;
  const cookieMap = new Map(allCookies.map((c) => [c.name, c.value]));

  let combined = cookieMap.get(baseKey) ?? '';
  if (!combined) {
    const chunks: string[] = [];
    for (let i = 0; i < 20; i++) {
      const part = cookieMap.get(`${baseKey}.${i}`);
      if (part === undefined) break;
      chunks.push(part);
    }
    combined = chunks.join('');
  }

  if (!combined) {
    return null;
  }

  let jsonText = combined;
  if (combined.startsWith('base64-')) {
    try {
      jsonText = Buffer.from(combined.slice('base64-'.length), 'base64url').toString('utf8');
    } catch {
      return null;
    }
  }

  try {
    const parsed = JSON.parse(jsonText) as { access_token?: unknown };
    return typeof parsed.access_token === 'string' && parsed.access_token.length > 0
      ? parsed.access_token
      : null;
  } catch {
    return null;
  }
}

async function verifySupabaseAccessTokenLocally(
  accessToken: string,
  supabaseUrl: string,
): Promise<{ id: string; email?: string } | null> {
  try {
    const normalizedBase = supabaseUrl.trim().replace(/\/+$/, '');
    const jwks = getSupabaseJwks(normalizedBase);
    const { payload } = await jwtVerify(accessToken, jwks, {
      issuer: `${normalizedBase}/auth/v1`,
      audience: 'authenticated',
    });

    if (typeof payload.sub !== 'string' || !payload.sub) {
      return null;
    }

    return {
      id: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : undefined,
    };
  } catch {
    return null;
  }
}

export type MemberWhitelistRecord = {
  id: string;
  authUserId: string | null;
  email: string;
  fullName: string;
  role: MemberRole;
  status: MemberStatus;
  isBcn: boolean;
  positionLabel: string | null;
  department?: string | null;
  cohortClassMajor?: string | null;
  school?: string | null;
  bio?: string | null;
  profileCompletedAt?: string | null;
  pendingProfile?: PendingMemberProfile | null;
  profileReviewStatus?: ProfileReviewStatus;
  profileReviewNote?: string | null;
};

export interface MemberLookupRepo {
  findByEmail(email: string): Promise<MemberWhitelistRecord | null>;
  findByAuthUserId?(authUserId: string): Promise<MemberWhitelistRecord | null>;
  linkAuthUserId?(memberId: string, authUserId: string): Promise<void>;
}

export type WhitelistCheckResult =
  | { ok: true; member: CoreMemberSession }
  | { ok: false; reason: 'not_whitelisted'; message: string }
  | { ok: false; reason: 'locked'; message: string };

type DbMemberRow = {
  id: string;
  auth_user_id: string | null;
  email: string;
  full_name: string;
  role: MemberRole;
  status: MemberStatus;
  is_bcn: boolean;
  position_label: string | null;
  department: string | null;
  cohort_class_major: string | null;
  school: string | null;
  bio: string | null;
  profile_completed_at: string | null;
  pending_profile_json: unknown;
  profile_review_status: ProfileReviewStatus | null;
  profile_review_note: string | null;
};

const MEMBER_SELECT_COLUMNS =
  'id, auth_user_id, email, full_name, role, status, is_bcn, position_label, department, cohort_class_major, school, bio, profile_completed_at, pending_profile_json, profile_review_status, profile_review_note';

function mapDbMemberRow(row: DbMemberRow): MemberWhitelistRecord {
  return {
    id: row.id,
    authUserId: row.auth_user_id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    status: row.status,
    isBcn: row.is_bcn,
    positionLabel: row.position_label,
    department: row.department ?? null,
    cohortClassMajor: row.cohort_class_major ?? null,
    school: row.school ?? null,
    bio: row.bio ?? null,
    profileCompletedAt: row.profile_completed_at ?? null,
    pendingProfile: parsePendingMemberProfile(row.pending_profile_json),
    profileReviewStatus: row.profile_review_status ?? 'none',
    profileReviewNote: row.profile_review_note ?? null,
  };
}

function toCoreMemberSession(record: MemberWhitelistRecord): CoreMemberSession {
  return {
    userId: record.id,
    email: record.email,
    fullName: record.fullName,
    role: record.role,
    status: record.status,
    isBcn: record.isBcn,
    positionLabel: record.positionLabel,
    ...(record.department !== undefined ? { department: record.department } : {}),
    ...(record.cohortClassMajor !== undefined
      ? { cohortClassMajor: record.cohortClassMajor }
      : {}),
    ...(record.school !== undefined ? { school: record.school } : {}),
    ...(record.bio !== undefined ? { bio: record.bio } : {}),
    ...(record.profileCompletedAt !== undefined
      ? { profileCompletedAt: record.profileCompletedAt }
      : {}),
    ...(record.pendingProfile !== undefined ? { pendingProfile: record.pendingProfile } : {}),
    ...(record.profileReviewStatus !== undefined
      ? { profileReviewStatus: record.profileReviewStatus }
      : {}),
    ...(record.profileReviewNote !== undefined
      ? { profileReviewNote: record.profileReviewNote }
      : {}),
  };
}

/**
 * Normalizes an email address for case-insensitive whitelist lookup.
 */
export function normalizeMemberEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Creates a Supabase service-role repository for live member whitelist lookups and auth linking.
 */
export function createSupabaseMemberLookupRepo(): MemberLookupRepo {
  const supabase = createSupabaseAdminClient();

  return {
    async findByEmail(email: string): Promise<MemberWhitelistRecord | null> {
      const normalized = normalizeMemberEmail(email);
      const { data, error } = await supabase
        .from('members')
        .select(MEMBER_SELECT_COLUMNS)
        .eq('email', normalized)
        .maybeSingle<DbMemberRow>();

      if (error) {
        throw new Error(`Failed to query member by email: ${error.message}`);
      }

      return data ? mapDbMemberRow(data) : null;
    },

    async findByAuthUserId(authUserId: string): Promise<MemberWhitelistRecord | null> {
      const { data, error } = await supabase
        .from('members')
        .select(MEMBER_SELECT_COLUMNS)
        .eq('auth_user_id', authUserId)
        .maybeSingle<DbMemberRow>();

      if (error) {
        throw new Error(`Failed to query member by auth_user_id: ${error.message}`);
      }

      return data ? mapDbMemberRow(data) : null;
    },

    async linkAuthUserId(memberId: string, authUserId: string): Promise<void> {
      const { error } = await supabase
        .from('members')
        .update({ auth_user_id: authUserId })
        .eq('id', memberId)
        .is('auth_user_id', null);

      if (error) {
        throw new Error(`Failed to link auth_user_id for member: ${error.message}`);
      }
      invalidateInternalCache('member-auth', 'internal-directory');
    },
  };
}

/**
 * Verifies that an OAuth email exists on the member whitelist and is not locked,
 * optionally linking `auth_user_id` on first successful login.
 */
export async function resolveWhitelistedMember(
  email: string,
  repo: MemberLookupRepo,
  authUserId?: string,
): Promise<WhitelistCheckResult> {
  const normalizedEmail = normalizeMemberEmail(email);
  if (!normalizedEmail) {
    return {
      ok: false,
      reason: 'not_whitelisted',
      message: WHITELIST_REJECT_MESSAGE,
    };
  }

  const record = await repo.findByEmail(normalizedEmail);
  if (!record) {
    return {
      ok: false,
      reason: 'not_whitelisted',
      message: WHITELIST_REJECT_MESSAGE,
    };
  }

  if (record.status === 'locked') {
    return {
      ok: false,
      reason: 'locked',
      message: 'Tài khoản thành viên đã bị khóa, vui lòng liên hệ BCN',
    };
  }

  if (authUserId && !record.authUserId && repo.linkAuthUserId) {
    await repo.linkAuthUserId(record.id, authUserId);
  }

  return {
    ok: true,
    member: toCoreMemberSession(record),
  };
}

/**
 * Resolves the active Supabase OAuth user and returns the member's live whitelist
 * record. Verifies the signed Supabase JWT locally via cached JWKS (<1ms) when
 * possible and falls back to `supabase.auth.getUser()` on expiry or refresh.
 * Member row lookups are cached server-side under `member-auth` and invalidated
 * immediately on admin edits, whitelist syncs, or auth linking.
 */
export async function getCoreMemberSession(): Promise<CoreMemberSession | null> {
  let allCookies: Array<{ name: string; value: string }> | null = null;

  // Fast path: anonymous visitors with no Supabase auth cookie skip network verification.
  try {
    const cookieStore = await cookies();
    allCookies = cookieStore.getAll();
    const hasSupabaseCookie = allCookies.some((cookie) => cookie.name.startsWith('sb-'));
    if (!hasSupabaseCookie) {
      return null;
    }
  } catch {
    // Outside Next.js request context (e.g., unit tests mocking createSupabaseServerClient)
  }

  let verifiedUser: { id: string; email?: string } | null = null;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!process.env.VITEST && allCookies && supabaseUrl) {
    const accessToken = extractSupabaseAccessTokenFromCookies(allCookies, supabaseUrl);
    if (accessToken) {
      verifiedUser = await verifySupabaseAccessTokenLocally(accessToken, supabaseUrl);
    }
  }

  if (!verifiedUser) {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return null;
    }
    verifiedUser = { id: user.id, email: user.email };
  }

  const normalizedEmail = verifiedUser.email ? normalizeMemberEmail(verifiedUser.email) : '';
  const userId = verifiedUser.id;

  const record = await cachedServerRead(
    ['member-auth', userId, normalizedEmail],
    'member-auth',
    async () => {
      const repo = createSupabaseMemberLookupRepo();
      let found = await repo.findByAuthUserId?.(userId);

      if (!found && normalizedEmail) {
        const byEmail = await repo.findByEmail(normalizedEmail);
        if (byEmail && byEmail.authUserId && byEmail.authUserId !== userId) {
          return null;
        }
        found = byEmail;
      }

      return found ?? null;
    },
    300,
  );

  if (!record) {
    return null;
  }

  return toCoreMemberSession(record);
}
