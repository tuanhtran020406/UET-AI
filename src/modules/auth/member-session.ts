import { cookies } from 'next/headers';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  WHITELIST_REJECT_MESSAGE,
  type CoreMemberSession,
  type MemberRole,
  type MemberStatus,
} from '@/modules/auth/types';

export type MemberWhitelistRecord = {
  id: string;
  authUserId: string | null;
  email: string;
  fullName: string;
  role: MemberRole;
  status: MemberStatus;
  isBcn: boolean;
  positionLabel: string | null;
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
};

const MEMBER_SELECT_COLUMNS =
  'id, auth_user_id, email, full_name, role, status, is_bcn, position_label';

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
 * Resolves the active Supabase OAuth user and re-reads the live `members` row from DB
 * so role downgrades or account locks take effect immediately.
 */
export async function getCoreMemberSession(): Promise<CoreMemberSession | null> {
  // Fast path: anonymous visitors with no Supabase auth cookie skip network verification.
  try {
    const cookieStore = await cookies();
    const hasSupabaseCookie = cookieStore
      .getAll()
      .some((cookie) => cookie.name.startsWith('sb-'));
    if (!hasSupabaseCookie) {
      return null;
    }
  } catch {
    // Outside Next.js request context (e.g., unit tests mocking createSupabaseServerClient)
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  const repo = createSupabaseMemberLookupRepo();
  let record = await repo.findByAuthUserId?.(user.id);

  if (!record && user.email) {
    const byEmail = await repo.findByEmail(normalizeMemberEmail(user.email));
    if (byEmail && byEmail.authUserId && byEmail.authUserId !== user.id) {
      return null;
    }
    record = byEmail;
  }

  if (!record) {
    return null;
  }

  return toCoreMemberSession(record);
}
