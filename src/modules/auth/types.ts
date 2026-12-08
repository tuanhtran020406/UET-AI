import type { CoreAdminSession } from '@/modules/admin-auth/session';

export type { CoreAdminSession };

export const WHITELIST_REJECT_MESSAGE =
  'Email chưa nằm trong danh sách thành viên CLB, vui lòng liên hệ BCN';

export const ALUMNI_DISABLED_CTA_MESSAGE =
  'Hoạt động chỉ dành cho thành viên đang hoạt động';

export type MemberRole = 'editor' | 'member';
export type MemberStatus = 'active' | 'alumni' | 'locked';
export type ProfileReviewStatus = 'none' | 'pending' | 'approved' | 'rejected';

export type PendingMemberProfile = {
  fullName: string;
  cohortClassMajor: string | null;
  school: string | null;
  department: string | null;
  bio: string | null;
  submittedAt: string;
};

/**
 * Safely parses `pending_profile_json` from PostgreSQL into a typed `PendingMemberProfile`.
 */
export function parsePendingMemberProfile(raw: unknown): PendingMemberProfile | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  const record = raw as Record<string, unknown>;
  const fullName = typeof record.fullName === 'string' ? record.fullName.trim() : '';
  if (!fullName) {
    return null;
  }

  const toNullableText = (value: unknown): string | null => {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  };

  return {
    fullName,
    cohortClassMajor: toNullableText(record.cohortClassMajor),
    school: toNullableText(record.school),
    department: toNullableText(record.department),
    bio: toNullableText(record.bio),
    submittedAt:
      typeof record.submittedAt === 'string' && record.submittedAt.trim()
        ? record.submittedAt
        : '',
  };
}

export type CoreMemberSession = {
  userId: string;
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

/**
 * Returns `true` when an authenticated active/alumni member still needs to confirm
 * their first-login profile (`profile_completed_at === null` in DB).
 * Legacy test fixtures omitting `profileCompletedAt` (`undefined`) are not gated.
 */
export function needsMemberOnboarding(member: CoreMemberSession | null | undefined): boolean {
  return Boolean(member && member.status !== 'locked' && member.profileCompletedAt === null);
}
