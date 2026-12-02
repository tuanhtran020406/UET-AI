import { NextResponse } from 'next/server';
import { invalidateInternalCache } from '@/lib/cache/public-cache';
import { getServerEnv } from '@/lib/env';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { timingSafeEqualText } from '@/modules/admin-auth/crypto';
import type { MemberRole, MemberStatus } from '@/modules/auth/types';
import { parseWhitelistRows, type WhitelistSheetStatus } from '@/modules/whitelist-sync/parser';
import { fetchPrivateSheetRows } from '@/modules/whitelist-sync/sheets-client';

export type ExistingMemberSyncRecord = {
  id: string;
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
};

export type NewMemberInsertInput = {
  email: string;
  fullName: string;
  role: MemberRole;
  status: WhitelistSheetStatus;
  department: string | null;
  generation: string | null;
  lastSyncedAt: string;
};

export type ExistingMemberUpdateInput = {
  id: string;
  fullName: string;
  department: string | null;
  generation: string | null;
  role?: MemberRole;
  status?: WhitelistSheetStatus;
  lastSyncedAt: string;
};

export type SyncLogInput = {
  triggeredBy: 'manual' | 'cron';
  adminId: string | null;
  status: 'success' | 'failed';
  addedCount: number;
  updatedCount: number;
  movedToAlumniCount: number;
  errorMessage: string | null;
};

export type WhitelistSyncDeps = {
  fetchRows: () => Promise<string[][]>;
  listMembers: () => Promise<ExistingMemberSyncRecord[]>;
  insertMembers: (members: NewMemberInsertInput[]) => Promise<void>;
  updateMember: (update: ExistingMemberUpdateInput) => Promise<void>;
  markMembersAlumni: (memberIds: string[], syncedAt: string) => Promise<void>;
  recordSyncLog: (log: SyncLogInput) => Promise<void>;
  now?: () => Date;
};

export type WhitelistSyncResult = {
  ok: boolean;
  status: 'success' | 'failed';
  addedCount: number;
  updatedCount: number;
  movedToAlumniCount: number;
  totalSheetMembers: number;
  errorMessage: string | null;
};

type DbMemberSyncRow = {
  id: string;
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
};

const MEMBER_SYNC_COLUMNS =
  'id, email, full_name, role, role_override, status, status_override, is_bcn, position_label, department, generation';

function mapDbMemberRow(row: DbMemberSyncRow): ExistingMemberSyncRecord {
  return {
    id: row.id,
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
  };
}

/**
 * Creates production Supabase service-role dependencies for `syncWhitelist`.
 */
export function createSupabaseWhitelistSyncDeps(): WhitelistSyncDeps {
  const supabase = createSupabaseAdminClient();

  return {
    fetchRows: fetchPrivateSheetRows,

    async listMembers(): Promise<ExistingMemberSyncRecord[]> {
      const { data, error } = await supabase.from('members').select(MEMBER_SYNC_COLUMNS);
      if (error) {
        throw new Error(`Failed to list existing members: ${error.message}`);
      }
      return ((data ?? []) as DbMemberSyncRow[]).map(mapDbMemberRow);
    },

    async insertMembers(members: NewMemberInsertInput[]): Promise<void> {
      if (members.length === 0) {
        return;
      }
      const rows = members.map((member) => ({
        email: member.email,
        full_name: member.fullName,
        role: member.role,
        status: member.status,
        department: member.department,
        generation: member.generation,
        last_synced_at: member.lastSyncedAt,
      }));
      const { error } = await supabase.from('members').insert(rows);
      if (error) {
        throw new Error(`Failed to insert synced members: ${error.message}`);
      }
    },

    async updateMember(update: ExistingMemberUpdateInput): Promise<void> {
      const patch: Record<string, unknown> = {
        full_name: update.fullName,
        department: update.department,
        generation: update.generation,
        last_synced_at: update.lastSyncedAt,
      };
      if (update.role !== undefined) {
        patch.role = update.role;
      }
      if (update.status !== undefined) {
        patch.status = update.status;
      }

      const { error } = await supabase.from('members').update(patch).eq('id', update.id);
      if (error) {
        throw new Error(`Failed to update member ${update.id}: ${error.message}`);
      }
    },

    async markMembersAlumni(memberIds: string[], syncedAt: string): Promise<void> {
      if (memberIds.length === 0) {
        return;
      }
      const { error } = await supabase
        .from('members')
        .update({ status: 'alumni', last_synced_at: syncedAt })
        .in('id', memberIds);
      if (error) {
        throw new Error(`Failed to move missing active members to alumni: ${error.message}`);
      }
    },

    async recordSyncLog(log: SyncLogInput): Promise<void> {
      const { error } = await supabase.from('whitelist_sync_logs').insert({
        triggered_by: log.triggeredBy,
        admin_id: log.adminId,
        status: log.status,
        added_count: log.addedCount,
        updated_count: log.updatedCount,
        moved_to_alumni_count: log.movedToAlumniCount,
        error_message: log.errorMessage,
      });
      if (error) {
        throw new Error(`Failed to write whitelist_sync_logs: ${error.message}`);
      }
    },
  };
}

/**
 * Synchronizes the `members` table with the private Google Sheets whitelist.
 * Fails safe with 0 DB mutations if fetching fails or returns 0 valid rows.
 */
export async function syncWhitelist(
  deps: WhitelistSyncDeps,
  options: { triggeredBy: 'manual' | 'cron'; adminId?: string | null },
): Promise<WhitelistSyncResult> {
  const syncedAt = (deps.now ? deps.now() : new Date()).toISOString();
  const adminId = options.adminId ?? null;

  const failSafely = async (
    errorMessage: string,
    totalSheetMembers = 0,
  ): Promise<WhitelistSyncResult> => {
    try {
      await deps.recordSyncLog({
        triggeredBy: options.triggeredBy,
        adminId,
        status: 'failed',
        addedCount: 0,
        updatedCount: 0,
        movedToAlumniCount: 0,
        errorMessage,
      });
    } catch {
      // Preserve the primary failure result even if audit logging also fails.
    }

    return {
      ok: false,
      status: 'failed',
      addedCount: 0,
      updatedCount: 0,
      movedToAlumniCount: 0,
      totalSheetMembers,
      errorMessage,
    };
  };

  let rawRows: string[][];
  try {
    rawRows = await deps.fetchRows();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Failed to read private Google Sheets whitelist';
    return failSafely(message);
  }

  const parsedMembers = parseWhitelistRows(rawRows);
  if (parsedMembers.length === 0) {
    return failSafely(
      'Google Sheets returned 0 valid whitelist rows; sync aborted without modifying members',
    );
  }

  try {
    const existingMembers = await deps.listMembers();
    const existingByEmail = new Map<string, ExistingMemberSyncRecord>();
    for (const member of existingMembers) {
      existingByEmail.set(member.email.trim().toLowerCase(), member);
    }

    const sheetEmails = new Set<string>();
    const toInsert: NewMemberInsertInput[] = [];
    const toUpdate: ExistingMemberUpdateInput[] = [];

    for (const parsed of parsedMembers) {
      sheetEmails.add(parsed.email);
      const existing = existingByEmail.get(parsed.email);

      if (!existing) {
        toInsert.push({
          email: parsed.email,
          fullName: parsed.fullName,
          role: parsed.role,
          status: parsed.status,
          department: parsed.department,
          generation: parsed.generation,
          lastSyncedAt: syncedAt,
        });
        continue;
      }

      const nextRole = !existing.roleOverride ? parsed.role : undefined;
      const nextStatus =
        !existing.statusOverride && existing.status !== 'locked' ? parsed.status : undefined;

      const hasChanges =
        existing.fullName !== parsed.fullName ||
        (existing.department ?? null) !== parsed.department ||
        (existing.generation ?? null) !== parsed.generation ||
        (nextRole !== undefined && existing.role !== nextRole) ||
        (nextStatus !== undefined && existing.status !== nextStatus);

      if (!hasChanges) {
        continue;
      }

      const update: ExistingMemberUpdateInput = {
        id: existing.id,
        fullName: parsed.fullName,
        department: parsed.department,
        generation: parsed.generation,
        lastSyncedAt: syncedAt,
      };

      if (nextRole !== undefined) {
        update.role = nextRole;
      }

      if (nextStatus !== undefined) {
        update.status = nextStatus;
      }

      toUpdate.push(update);
    }

    const missingActiveIds = existingMembers
      .filter(
        (member) =>
          !sheetEmails.has(member.email.trim().toLowerCase()) &&
          member.status === 'active' &&
          !member.statusOverride,
      )
      .map((member) => member.id);

    if (toInsert.length > 0) {
      await deps.insertMembers(toInsert);
    }

    const UPDATE_CONCURRENCY = 10;
    for (let i = 0; i < toUpdate.length; i += UPDATE_CONCURRENCY) {
      const chunk = toUpdate.slice(i, i + UPDATE_CONCURRENCY);
      await Promise.all(chunk.map((update) => deps.updateMember(update)));
    }

    if (missingActiveIds.length > 0) {
      await deps.markMembersAlumni(missingActiveIds, syncedAt);
    }

    await deps.recordSyncLog({
      triggeredBy: options.triggeredBy,
      adminId,
      status: 'success',
      addedCount: toInsert.length,
      updatedCount: toUpdate.length,
      movedToAlumniCount: missingActiveIds.length,
      errorMessage: null,
    });

    invalidateInternalCache('member-auth', 'internal-directory');

    return {
      ok: true,
      status: 'success',
      addedCount: toInsert.length,
      updatedCount: toUpdate.length,
      movedToAlumniCount: missingActiveIds.length,
      totalSheetMembers: parsedMembers.length,
      errorMessage: null,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unexpected database error during whitelist sync';
    return failSafely(message, parsedMembers.length);
  }
}

function extractBearerToken(authorizationHeader: string | null): string | null {
  if (!authorizationHeader) {
    return null;
  }
  const match = authorizationHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return null;
  }
  const token = match[1]?.trim();
  return token ? token : null;
}

/**
 * Shared handler for both `GET` (Vercel Cron) and `POST` (VPS crontab) whitelist sync requests.
 */
export async function handleCronSync(
  request: Request,
  options?: { cronSecret?: string; syncDeps?: WhitelistSyncDeps },
): Promise<NextResponse> {
  const expectedSecret = options?.cronSecret ?? getServerEnv().CRON_SECRET;
  const providedToken = extractBearerToken(request.headers.get('authorization'));

  if (!providedToken || !timingSafeEqualText(providedToken, expectedSecret)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const deps = options?.syncDeps ?? createSupabaseWhitelistSyncDeps();
  const result = await syncWhitelist(deps, {
    triggeredBy: 'cron',
    adminId: null,
  });

  if (!result.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: result.errorMessage ?? 'Whitelist sync failed',
        result,
      },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true, result }, { status: 200 });
}
