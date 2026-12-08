import { z } from 'zod';
import { invalidateInternalCache } from '@/lib/cache/public-cache';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import {
  parsePendingMemberProfile,
  type CoreMemberSession,
  type PendingMemberProfile,
  type ProfileReviewStatus,
} from '@/modules/auth/types';

export const memberProfileOnboardingSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Họ và tên phải có ít nhất 2 ký tự')
    .max(120, 'Họ và tên không được vượt quá 120 ký tự'),
  cohortClassMajor: z
    .string()
    .trim()
    .min(2, 'Vui lòng nhập lớp / khóa / ngành học')
    .max(160, 'Lớp / khóa / ngành không được vượt quá 160 ký tự'),
  school: z
    .string()
    .trim()
    .max(160, 'Tên trường không được vượt quá 160 ký tự')
    .nullable()
    .optional()
    .transform((value) => {
      if (value === undefined || value === null) return null;
      return value.length > 0 ? value : null;
    }),
  department: z
    .string()
    .trim()
    .min(2, 'Vui lòng chọn hoặc nhập ban hoạt động')
    .max(150, 'Tên ban không được vượt quá 150 ký tự'),
  bio: z
    .string()
    .trim()
    .max(1000, 'Mô tả bản thân không được vượt quá 1000 ký tự')
    .nullable()
    .optional()
    .transform((value) => {
      if (value === undefined || value === null) return null;
      return value.length > 0 ? value : null;
    })
    .refine((value) => value === null || value.length >= 10, {
      message: 'Nếu nhập mô tả bản thân, vui lòng viết tối thiểu 10 ký tự hợp lệ',
    }),
});

export type MemberProfileOnboardingInput = z.infer<typeof memberProfileOnboardingSchema>;

export type MemberProfileUpdateResult = {
  confirmedWithoutChanges: boolean;
  reviewStatus: ProfileReviewStatus;
  pendingProfile: PendingMemberProfile | null;
  fullName: string;
  cohortClassMajor: string | null;
  school: string | null;
  department: string | null;
  bio: string | null;
  profileCompletedAt: string;
};

function normField(value: string | null | undefined): string {
  return (value ?? '').trim();
}

/**
 * Handles member first-login confirmation or self-service profile edits:
 * - If nothing differs from the member's current approved/Sheet data, marks `profile_completed_at`
 *   so the member can browse immediately.
 * - If any field is modified or supplemented, stages changes in `pending_profile_json` with
 *   `profile_review_status = 'pending'` and keeps `full_name`, `department`, `cohort_class_major`,
 *   `school`, `bio` untouched until Admin approval, while still setting `profile_completed_at`
 *   so the member can continue using the portal normally.
 * Never modifies `role`, `status`, `is_bcn`, `position_label`, `email`, or `auth_user_id`.
 */
export async function updateOwnMemberProfile(
  member: CoreMemberSession,
  input: MemberProfileOnboardingInput,
): Promise<MemberProfileUpdateResult> {
  const supabase = createSupabaseAdminClient();
  const nowIso = new Date().toISOString();
  const completedAt = member.profileCompletedAt ?? nowIso;

  const normalizedSchool = input.school ?? null;
  const normalizedBio = input.bio ?? null;

  const hasChanges =
    normField(input.fullName) !== normField(member.fullName) ||
    normField(input.cohortClassMajor) !== normField(member.cohortClassMajor) ||
    normField(normalizedSchool) !== normField(member.school) ||
    normField(input.department) !== normField(member.department) ||
    normField(normalizedBio) !== normField(member.bio);

  let updatePayload: Record<string, unknown>;

  if (!hasChanges) {
    const nextReviewStatus: ProfileReviewStatus =
      member.profileReviewStatus === 'approved' ? 'approved' : 'none';
    updatePayload = {
      profile_completed_at: completedAt,
      pending_profile_json: null,
      profile_review_status: nextReviewStatus,
      profile_review_note: null,
    };
  } else {
    const pendingProfile: PendingMemberProfile = {
      fullName: input.fullName,
      cohortClassMajor: input.cohortClassMajor,
      school: normalizedSchool,
      department: input.department,
      bio: normalizedBio,
      submittedAt: nowIso,
    };

    updatePayload = {
      pending_profile_json: pendingProfile,
      profile_review_status: 'pending',
      profile_review_note: null,
      profile_completed_at: completedAt,
    };
  }

  const { data, error } = await supabase
    .from('members')
    .update(updatePayload)
    .eq('id', member.userId)
    .select(
      'full_name, cohort_class_major, school, department, bio, profile_completed_at, profile_review_status, pending_profile_json',
    )
    .maybeSingle<{
      full_name: string;
      cohort_class_major: string | null;
      school: string | null;
      department: string | null;
      bio: string | null;
      profile_completed_at: string | null;
      profile_review_status: ProfileReviewStatus | null;
      pending_profile_json: unknown;
    }>();

  if (error) {
    throw new Error(`Không thể lưu thông tin thành viên: ${error.message}`);
  }

  if (!data) {
    throw new Error('Không tìm thấy hồ sơ thành viên trong cơ sở dữ liệu');
  }

  invalidateInternalCache('member-auth', 'internal-directory');

  const reviewStatus = data.profile_review_status ?? (hasChanges ? 'pending' : 'none');

  return {
    confirmedWithoutChanges: !hasChanges,
    reviewStatus,
    pendingProfile: parsePendingMemberProfile(data.pending_profile_json),
    fullName: data.full_name,
    cohortClassMajor: data.cohort_class_major ?? null,
    school: data.school ?? null,
    department: data.department ?? null,
    bio: data.bio ?? null,
    profileCompletedAt: data.profile_completed_at ?? completedAt,
  };
}
