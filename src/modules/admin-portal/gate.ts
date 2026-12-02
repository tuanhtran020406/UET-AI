import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getServerEnv } from '@/lib/env';
import { invalidateInternalCache } from '@/lib/cache/public-cache';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import {
  AdminAuthError,
  createSupabaseAdminAccountRepo,
} from '@/modules/admin-auth/service';
import { AuthError, requireAdmin } from '@/modules/auth/guards';
import { getCoreMemberSession } from '@/modules/auth/member-session';
import type { CoreAdminSession, MemberRole, MemberStatus } from '@/modules/auth/types';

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

/**
 * Extracts the client IP from request headers (`x-forwarded-for` first hop or `x-real-ip`)
 * for rate-limiting keys.
 */
export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const firstHop = forwarded.split(',')[0]?.trim();
    if (firstHop) {
      return firstHop;
    }
  }

  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) {
    return realIp;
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
  department: string | null;
  generation: string | null;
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

export const adminMemberPatchSchema = z
  .object({
    role: z.enum(['editor', 'member']).optional(),
    roleOverride: z.boolean().optional(),
    positionLabel: z
      .string()
      .max(150, 'Chức vụ không được vượt quá 150 ký tự')
      .nullable()
      .optional()
      .transform((value) => {
        if (value === undefined) return undefined;
        if (value === null) return null;
        const trimmed = value.trim();
        return trimmed.length > 0 ? trimmed : null;
      }),
    isBcn: z.boolean().optional(),
    status: z.enum(['active', 'alumni', 'locked']).optional(),
    statusOverride: z.boolean().optional(),
    resetOverrides: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.role !== undefined ||
      data.roleOverride !== undefined ||
      data.positionLabel !== undefined ||
      data.isBcn !== undefined ||
      data.status !== undefined ||
      data.statusOverride !== undefined ||
      data.resetOverrides === true,
    { message: 'Không có trường nào cần cập nhật' },
  );

export type AdminMemberPatchInput = z.infer<typeof adminMemberPatchSchema>;

export class AdminMemberNotFoundError extends Error {
  readonly status = 404 as const;

  constructor(message = 'Không tìm thấy thành viên') {
    super(message);
    this.name = 'AdminMemberNotFoundError';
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
  department: string | null;
  generation: string | null;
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
    department: row.department,
    generation: row.generation,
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
  const { data, error } = await supabase
    .from('members')
    .select('*')
    .order('is_bcn', { ascending: false })
    .order('full_name', { ascending: true });

  if (error) {
    throw new Error(`Không thể tải danh sách thành viên: ${error.message}`);
  }

  return ((data ?? []) as DbMemberRow[]).map(mapMemberRow);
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
 * Updates a member's role/status overrides, BCN flag, or resets sheet overrides.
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

  if (input.positionLabel !== undefined) {
    patch.position_label = input.positionLabel;
  }

  if (input.isBcn !== undefined) {
    patch.is_bcn = input.isBcn;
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

  if (error instanceof AdminMemberNotFoundError) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 404 });
  }

  return NextResponse.json({ ok: false, error: fallbackMessage }, { status: 500 });
}
