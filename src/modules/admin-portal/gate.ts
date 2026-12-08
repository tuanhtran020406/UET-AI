import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getServerEnv } from '@/lib/env';
import { invalidateInternalCache } from '@/lib/cache/public-cache';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { optionalNullableString } from '@/lib/validation/fields';
import {
  AdminAuthError,
  createSupabaseAdminAccountRepo,
} from '@/modules/admin-auth/service';
import { AuthError, requireAdmin } from '@/modules/auth/guards';
import { getCoreMemberSession } from '@/modules/auth/member-session';
import {
  parsePendingMemberProfile,
  type CoreAdminSession,
  type MemberRole,
  type MemberStatus,
  type PendingMemberProfile,
  type ProfileReviewStatus,
} from '@/modules/auth/types';
import { safeEmitNotification } from '@/modules/notifications/service';

const DEFAULT_ADMIN_GATE_SEGMENT = 'system-gate-admin';

/**
 * Resolves the configured Hidden Admin Gate path segment safely, falling back
 * to `process.env.ADMIN_GATE_PATH` or `'system-gate-admin'` when full server env
 * validation is unavailable during offline Next.js builds.
 */
export function resolveSafeAdminGateSegment(): string {
  try {
    return getServerEnv().ADMIN_GATE_SEGMENT;
  } catch {
    const raw = process.env.ADMIN_GATE_PATH?.trim().replace(/^\/+|\/+$/g, '');
    if (raw && /^[a-zA-Z0-9_-]+$/.test(raw)) {
      return raw;
    }
    return DEFAULT_ADMIN_GATE_SEGMENT;
  }
}

/**
 * Performs an exact segment match against the configured `ADMIN_GATE_SEGMENT`.
 * Rejects trailing slashes, nested paths, empty strings, and lookalikes.
 */
export function isMatchingAdminGateSegment(
  segment: string,
  env?: { ADMIN_GATE_SEGMENT: string },
): boolean {
  if (!segment || segment.includes('/')) {
    return false;
  }

  const expected = env ? env.ADMIN_GATE_SEGMENT : resolveSafeAdminGateSegment();
  if (!expected || expected.includes('/')) {
    return false;
  }

  return segment === expected;
}

function isPrivateOrLocalIp(ip: string): boolean {
  return (
    ip === '::1' ||
    ip === '127.0.0.1' ||
    ip.startsWith('10.') ||
    ip.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip) ||
    ip.toLowerCase().startsWith('fc') ||
    ip.toLowerCase().startsWith('fd')
  );
}

/**
 * Extracts the client IP from request headers, preferring trusted single-hop headers
 * and selecting the rightmost non-private hop from `x-forwarded-for` to thwart client spoofing.
 */
export function extractClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) {
    return cfIp;
  }

  const vercelIp = request.headers.get('x-vercel-forwarded-for')?.split(',').pop()?.trim();
  if (vercelIp) {
    return vercelIp;
  }

  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) {
    return realIp;
  }

  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const hops = forwarded
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    for (let i = hops.length - 1; i >= 0; i -= 1) {
      if (!isPrivateOrLocalIp(hops[i])) {
        return hops[i];
      }
    }
    if (hops[0]) {
      return hops[0];
    }
  }

  return 'unknown';
}

/**
 * Ensures the caller holds a valid Hidden Admin Gate session.
 * Returns `403` when a regular member/editor session is present without an admin session,
 * and `401` when the caller is completely unauthenticated.
 */
export async function requireAdminApiSession(): Promise<CoreAdminSession> {
  let admin: CoreAdminSession;
  try {
    admin = await requireAdmin();
  } catch (error) {
    if (error instanceof AuthError && error.status === 401 && error.code !== 'INACTIVE_ADMIN') {
      const member = await getCoreMemberSession().catch(() => null);
      if (member) {
        throw new AuthError(
          'Chỉ quản trị viên Hidden Admin Gate mới có quyền truy cập',
          403,
          'ADMIN_REQUIRED',
        );
      }
    }
    throw error;
  }

  const account = await createSupabaseAdminAccountRepo().findById(admin.adminId);
  if (!account || !account.isActive) {
    throw new AuthError(
      'Tài khoản quản trị không tồn tại hoặc đã bị vô hiệu hóa',
      401,
      'INACTIVE_ADMIN',
    );
  }

  return {
    adminId: account.id,
    username: account.username,
    isRoot: account.isRoot,
  };
}

export type AdminMemberRecord = {
  id: string;
  authUserId: string | null;
  email: string;
  fullName: string;
  role: MemberRole;
  roleOverride: boolean;
  status: MemberStatus;
  statusOverride: boolean;
  isBcn: boolean;
  positionLabel: string | null;
  positionOverride?: boolean;
  department: string | null;
  generation: string | null;
  cohortClassMajor?: string | null;
  school?: string | null;
  bio?: string | null;
  profileCompletedAt?: string | null;
  pendingProfile?: PendingMemberProfile | null;
  profileReviewStatus?: ProfileReviewStatus;
  profileReviewNote?: string | null;
  lastSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type WhitelistSyncLogRecord = {
  id: string;
  triggeredBy: 'manual' | 'cron';
  adminId: string | null;
  status: 'success' | 'failed';
  addedCount: number;
  updatedCount: number;
  movedToAlumniCount: number;
  errorMessage: string | null;
  createdAt: string;
};

const optionalNullablePatchText = (maxLen: number, _label: string) =>
  optionalNullableString(maxLen);

export const adminMemberPatchSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Họ và tên phải có ít nhất 2 ký tự')
      .max(120, 'Họ và tên không được vượt quá 120 ký tự')
      .optional(),
    department: optionalNullablePatchText(120, 'Ban / Tiểu ban'),
    cohortClassMajor: optionalNullablePatchText(120, 'Khóa / Lớp / Ngành'),
    school: optionalNullablePatchText(160, 'Trường'),
    bio: optionalNullablePatchText(500, 'Mô tả bản thân'),
    role: z.enum(['editor', 'member']).optional(),
    roleOverride: z.boolean().optional(),
    positionLabel: optionalNullablePatchText(150, 'Chức vụ'),
    positionOverride: z.boolean().optional(),
    isBcn: z.boolean().optional(),
    status: z.enum(['active', 'alumni', 'locked']).optional(),
    statusOverride: z.boolean().optional(),
    resetOverrides: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.fullName !== undefined ||
      data.department !== undefined ||
      data.cohortClassMajor !== undefined ||
      data.school !== undefined ||
      data.bio !== undefined ||
      data.role !== undefined ||
      data.roleOverride !== undefined ||
      data.positionLabel !== undefined ||
      data.positionOverride !== undefined ||
      data.isBcn !== undefined ||
      data.status !== undefined ||
      data.statusOverride !== undefined ||
      data.resetOverrides === true,
    { message: 'Không có trường nào cần cập nhật' },
  );

export type AdminMemberPatchInput = z.infer<typeof adminMemberPatchSchema>;

export const adminProfileReviewSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  note: optionalNullablePatchText(300, 'Ghi chú duyệt hồ sơ'),
});

export type AdminProfileReviewInput = z.infer<typeof adminProfileReviewSchema>;

const optionalTrimmedText = (maxLen: number, _label: string) =>
  optionalNullableString(maxLen).transform((value) => value ?? null);

export const adminMemberCreateSchema = z.object({
  email: z
    .string()
    .trim()
    .min(3, 'Vui lòng nhập email thành viên')
    .email('Email thành viên không hợp lệ')
    .max(255)
    .transform((value) => value.toLowerCase()),
  fullName: z
    .string()
    .max(120, 'Họ và tên không được vượt quá 120 ký tự')
    .optional()
    .default('')
    .transform((value) => value.trim()),
  department: optionalTrimmedText(150, 'Tên ban'),
  cohortClassMajor: optionalTrimmedText(160, 'Khóa / lớp / ngành'),
  school: optionalTrimmedText(160, 'Trường'),
  positionLabel: optionalTrimmedText(150, 'Chức vụ'),
  role: z.enum(['member', 'editor']).default('member'),
  isBcn: z.boolean().default(false),
  status: z.enum(['active', 'alumni']).default('active'),
});

export type AdminMemberCreateInput = z.infer<typeof adminMemberCreateSchema>;

export class AdminMemberDuplicateError extends Error {
  readonly status = 409 as const;

  constructor(message = 'Email này đã tồn tại trong danh sách thành viên') {
    super(message);
    this.name = 'AdminMemberDuplicateError';
  }
}

export class AdminMemberNotFoundError extends Error {
  readonly status = 404 as const;

  constructor(message = 'Không tìm thấy thành viên') {
    super(message);
    this.name = 'AdminMemberNotFoundError';
  }
}

export class AdminProfileReviewError extends Error {
  readonly status = 400 as const;

  constructor(message = 'Thành viên này không có hồ sơ bổ sung chờ duyệt') {
    super(message);
    this.name = 'AdminProfileReviewError';
  }
}

type DbMemberRow = {
  id: string;
  auth_user_id: string | null;
  email: string;
  full_name: string;
  role: MemberRole;
  role_override: boolean;
  status: MemberStatus;
  status_override: boolean;
  is_bcn: boolean;
  position_label: string | null;
  position_override?: boolean | null;
  department: string | null;
  generation: string | null;
  cohort_class_major: string | null;
  school?: string | null;
  bio: string | null;
  profile_completed_at: string | null;
  pending_profile_json?: unknown;
  profile_review_status?: ProfileReviewStatus | null;
  profile_review_note?: string | null;
  last_synced_at: string | null;
  created_at: string;
  updated_at: string;
};

type DbSyncLogRow = {
  id: string;
  triggered_by: 'manual' | 'cron';
  admin_id: string | null;
  status: 'success' | 'failed';
  added_count: number;
  updated_count: number;
  moved_to_alumni_count: number;
  error_message: string | null;
  created_at: string;
};

function mapMemberRow(row: DbMemberRow): AdminMemberRecord {
  return {
    id: row.id,
    authUserId: row.auth_user_id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    roleOverride: row.role_override,
    status: row.status,
    statusOverride: row.status_override,
    isBcn: row.is_bcn,
    positionLabel: row.position_label,
    positionOverride: Boolean(row.position_override),
    department: row.department,
    generation: row.generation,
    cohortClassMajor: row.cohort_class_major ?? null,
    school: row.school ?? null,
    bio: row.bio ?? null,
    profileCompletedAt: row.profile_completed_at ?? null,
    pendingProfile: parsePendingMemberProfile(row.pending_profile_json),
    profileReviewStatus: row.profile_review_status ?? 'none',
    profileReviewNote: row.profile_review_note ?? null,
    lastSyncedAt: row.last_synced_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSyncLogRow(row: DbSyncLogRow): WhitelistSyncLogRecord {
  return {
    id: row.id,
    triggeredBy: row.triggered_by,
    adminId: row.admin_id,
    status: row.status,
    addedCount: row.added_count,
    updatedCount: row.updated_count,
    movedToAlumniCount: row.moved_to_alumni_count,
    errorMessage: row.error_message,
    createdAt: row.created_at,
  };
}

/**
 * Lists all members with privilege and override flags for the Hidden Admin Gate dashboard.
 */
export async function listAdminMembers(): Promise<AdminMemberRecord[]> {
  const supabase = createSupabaseAdminClient();
  const rows: DbMemberRow[] = [];
  const PAGE_SIZE = 1000;

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('members')
      .select('*')
      .order('is_bcn', { ascending: false })
      .order('full_name', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      throw new Error(`Không thể tải danh sách thành viên: ${error.message}`);
    }

    const batch = (data ?? []) as DbMemberRow[];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) {
      break;
    }
  }

  return rows.map(mapMemberRow);
}

/**
 * Lists recent Google Sheets whitelist sync audit logs.
 */
export async function listWhitelistSyncLogs(limit = 20): Promise<WhitelistSyncLogRecord[]> {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from('whitelist_sync_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Không thể tải lịch sử đồng bộ whitelist: ${error.message}`);
  }

  return ((data ?? []) as DbSyncLogRow[]).map(mapSyncLogRow);
}

/**
 * Finds a single member record by ID for RBAC and profile review checks.
 */
export async function findAdminMemberById(id: string): Promise<AdminMemberRecord | null> {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from('members')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw new Error(`Không thể tải thông tin thành viên: ${error.message}`);
  }

  return data ? mapMemberRow(data as DbMemberRow) : null;
}

/**
 * Manually adds a member to the whitelist from the Hidden Admin Gate dashboard.
 * Sets `role_override` and `status_override` so Google Sheets sync does not revert them.
 */
export async function createAdminMember(
  input: AdminMemberCreateInput,
): Promise<AdminMemberRecord> {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from('members')
    .insert({
      email: input.email,
      full_name: input.fullName,
      department: input.department,
      cohort_class_major: input.cohortClassMajor,
      school: input.school,
      position_label: input.positionLabel,
      position_override: Boolean(input.positionLabel || input.isBcn),
      role: input.role,
      role_override: true,
      status: input.status,
      status_override: true,
      is_bcn: input.isBcn,
    })
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new AdminMemberDuplicateError();
    }
    throw new Error(`Không thể thêm thành viên mới: ${error.message}`);
  }

  invalidateInternalCache('member-auth', 'internal-directory');
  return mapMemberRow(data as DbMemberRow);
}

/**
 * Updates a member's role/status/position overrides, BCN flag, profile fields, or resets sheet overrides.
 */
export async function updateAdminMember(
  id: string,
  input: AdminMemberPatchInput,
): Promise<AdminMemberRecord> {
  const supabase = createSupabaseAdminClient();
  const patch: Record<string, unknown> = {};

  if (input.resetOverrides) {
    patch.role_override = false;
    patch.status_override = false;
    patch.position_override = false;
  } else {
    if (input.role !== undefined) {
      patch.role = input.role;
      patch.role_override = input.roleOverride ?? true;
    } else if (input.roleOverride !== undefined) {
      patch.role_override = input.roleOverride;
    }

    if (input.status !== undefined) {
      patch.status = input.status;
      patch.status_override = input.statusOverride ?? true;
    } else if (input.statusOverride !== undefined) {
      patch.status_override = input.statusOverride;
    }
  }

  if (input.fullName !== undefined) {
    patch.full_name = input.fullName;
  }

  if (input.department !== undefined) {
    patch.department = input.department;
  }

  if (input.cohortClassMajor !== undefined) {
    patch.cohort_class_major = input.cohortClassMajor;
  }

  if (input.school !== undefined) {
    patch.school = input.school;
  }

  if (input.bio !== undefined) {
    patch.bio = input.bio;
  }

  if (input.positionLabel !== undefined) {
    patch.position_label = input.positionLabel;
  }

  if (input.isBcn !== undefined) {
    patch.is_bcn = input.isBcn;
  }

  if (!input.resetOverrides) {
    if (input.positionOverride !== undefined) {
      patch.position_override = input.positionOverride;
    } else if (input.positionLabel !== undefined || input.isBcn !== undefined) {
      patch.position_override = true;
    }
  }

  const { data, error } = await supabase
    .from('members')
    .update(patch)
    .eq('id', id)
    .select('*')
    .maybeSingle();

  if (error) {
    throw new Error(`Không thể cập nhật thông tin thành viên: ${error.message}`);
  }

  if (!data) {
    throw new AdminMemberNotFoundError();
  }

  invalidateInternalCache('member-auth', 'internal-directory');
  return mapMemberRow(data as DbMemberRow);
}

/**
 * Approves or rejects a member's pending profile edits (`pending_profile_json`).
 */
export async function reviewAdminMemberProfile(
  id: string,
  input: AdminProfileReviewInput,
): Promise<AdminMemberRecord> {
  const existing = await findAdminMemberById(id);
  if (!existing) {
    throw new AdminMemberNotFoundError();
  }

  if (existing.profileReviewStatus !== 'pending' || !existing.pendingProfile) {
    throw new AdminProfileReviewError();
  }

  const supabase = createSupabaseAdminClient();
  const pending = existing.pendingProfile;
  const nowIso = new Date().toISOString();

  const patch: Record<string, unknown> =
    input.decision === 'approve'
      ? {
          full_name: pending.fullName,
          cohort_class_major: pending.cohortClassMajor,
          school: pending.school,
          department: pending.department,
          bio: pending.bio,
          pending_profile_json: null,
          profile_review_status: 'approved',
          profile_review_note: input.note ?? null,
          profile_completed_at: existing.profileCompletedAt ?? nowIso,
        }
      : {
          pending_profile_json: null,
          profile_review_status: 'rejected',
          profile_review_note:
            input.note ?? 'Thông tin bổ sung chưa khớp danh sách CLB, vui lòng kiểm tra và gửi lại.',
        };

  const { data, error } = await supabase
    .from('members')
    .update(patch)
    .eq('id', id)
    .eq('profile_review_status', 'pending')
    .select('*')
    .maybeSingle();

  if (error) {
    throw new Error(`Không thể xử lý duyệt hồ sơ thành viên: ${error.message}`);
  }

  if (!data) {
    throw new AdminProfileReviewError(
      'Yêu cầu duyệt hồ sơ này đã thay đổi hoặc đã được xử lý trước đó',
    );
  }

  invalidateInternalCache('member-auth', 'internal-directory');

  if (input.decision === 'approve') {
    await safeEmitNotification({
      scope: 'personal',
      recipientMemberId: id,
      category: 'system',
      title: 'Hồ sơ thành viên đã được duyệt',
      body: 'Admin đã phê duyệt thông tin bổ sung/chỉnh sửa cho hồ sơ thành viên của bạn.',
      href: '/gioi-thieu',
      dedupeKey: `profile-review-approved:${id}:${nowIso}`,
    });
  } else {
    const rejectNote = String(patch.profile_review_note);
    await safeEmitNotification({
      scope: 'personal',
      recipientMemberId: id,
      category: 'system',
      title: 'Đề xuất cập nhật hồ sơ cần chỉnh sửa',
      body: rejectNote,
      href: '/',
      dedupeKey: `profile-review-rejected:${id}:${nowIso}`,
    });
  }

  return mapMemberRow(data as DbMemberRow);
}

/**
 * Maps admin portal route errors (`AuthError`, `AdminAuthError`, `AdminMemberNotFoundError`)
 * into structured JSON responses without leaking internal stack traces.
 */
export function handleAdminRouteError(error: unknown, fallbackMessage: string): NextResponse {
  if (error instanceof AuthError) {
    return NextResponse.json(
      { ok: false, error: error.message, code: error.code },
      { status: error.status },
    );
  }

  if (error instanceof AdminAuthError) {
    return NextResponse.json(
      { ok: false, error: error.message, code: error.code },
      { status: error.status },
    );
  }

  if (error instanceof AdminMemberDuplicateError) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 409 });
  }

  if (error instanceof AdminMemberNotFoundError) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 404 });
  }

  if (error instanceof AdminProfileReviewError) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: false, error: fallbackMessage }, { status: 500 });
}
