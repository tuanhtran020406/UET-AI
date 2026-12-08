import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  mockGetServerEnv,
  mockRequireAdmin,
  mockCreateSupabaseAdminClient,
  mockSheetsValuesGet,
  mockJwtArgs,
} = vi.hoisted(() => ({
  mockGetServerEnv: vi.fn(),
  mockRequireAdmin: vi.fn(),
  mockCreateSupabaseAdminClient: vi.fn(),
  mockSheetsValuesGet: vi.fn(),
  mockJwtArgs: [] as unknown[],
}));

vi.mock('@/lib/env', () => ({
  getServerEnv: mockGetServerEnv,
}));

vi.mock('@/modules/auth/guards', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/modules/auth/guards')>();
  return {
    ...actual,
    requireAdmin: mockRequireAdmin,
  };
});

vi.mock('@/lib/supabase/admin', () => ({
  createSupabaseAdminClient: mockCreateSupabaseAdminClient,
}));

vi.mock('googleapis', () => {
  class MockJWT {
    constructor(options: unknown) {
      mockJwtArgs.push(options);
    }
  }

  return {
    google: {
      auth: {
        JWT: MockJWT,
      },
      sheets: vi.fn(() => ({
        spreadsheets: {
          values: {
            get: mockSheetsValuesGet,
          },
        },
      })),
    },
  };
});

import { POST as adminSyncPost } from '@/app/api/admin/whitelist/sync/route';
import { GET as cronGet, POST as cronPost } from '@/app/api/cron/sync-whitelist/route';
import { AuthError } from '@/modules/auth/guards';
import { parseWhitelistRows } from '@/modules/whitelist-sync/parser';
import { fetchPrivateSheetRows } from '@/modules/whitelist-sync/sheets-client';
import {
  syncWhitelist,
  type ExistingMemberSyncRecord,
  type SyncLogInput,
  type WhitelistSyncDeps,
} from '@/modules/whitelist-sync/sync-service';

function makeExistingMember(
  overrides: Partial<ExistingMemberSyncRecord> = {},
): ExistingMemberSyncRecord {
  return {
    id: 'member-1',
    email: 'member1@vnu.edu.vn',
    fullName: 'Nguyen Van A',
    role: 'member',
    roleOverride: false,
    status: 'active',
    statusOverride: false,
    isBcn: false,
    positionLabel: null,
    positionOverride: false,
    department: 'Ban Thành Viên · Tiểu ban Chuyên môn',
    cohortClassMajor: null,
    school: null,
    generation: 'K68',
    ...overrides,
  };
}

function createMemorySyncDeps(
  initialMembers: ExistingMemberSyncRecord[],
  rowsOrError: string[][] | Error,
): {
  deps: WhitelistSyncDeps;
  members: ExistingMemberSyncRecord[];
  logs: SyncLogInput[];
  spies: {
    insertMembers: ReturnType<typeof vi.fn>;
    updateMember: ReturnType<typeof vi.fn>;
    markMembersAlumni: ReturnType<typeof vi.fn>;
    recordSyncLog: ReturnType<typeof vi.fn>;
  };
} {
  const members = initialMembers.map((m) => ({ ...m }));
  const logs: SyncLogInput[] = [];

  const insertMembers = vi.fn(async (newMembers) => {
    for (const item of newMembers) {
      members.push({
        id: `member-${members.length + 1}`,
        email: item.email,
        fullName: item.fullName,
        role: item.role,
        roleOverride: false,
        status: item.status,
        statusOverride: false,
        isBcn: item.isBcn,
        positionLabel: item.positionLabel,
        positionOverride: false,
        department: item.department,
        cohortClassMajor: item.cohortClassMajor,
        school: item.school,
        generation: item.generation,
      });
    }
  });

  const updateMember = vi.fn(async (update) => {
    const target = members.find((m) => m.id === update.id);
    if (!target) {
      throw new Error(`Member ${update.id} not found`);
    }
    target.fullName = update.fullName;
    target.department = update.department;
    target.cohortClassMajor = update.cohortClassMajor;
    target.school = update.school;
    target.generation = update.generation;
    if (update.positionLabel !== undefined) {
      target.positionLabel = update.positionLabel;
    }
    if (update.isBcn !== undefined) {
      target.isBcn = update.isBcn;
    }
    if (update.role !== undefined) {
      target.role = update.role;
    }
    if (update.status !== undefined) {
      target.status = update.status;
    }
  });

  const markMembersAlumni = vi.fn(async (memberIds) => {
    for (const member of members) {
      if (memberIds.includes(member.id)) {
        member.status = 'alumni';
      }
    }
  });

  const recordSyncLog = vi.fn(async (log) => {
    logs.push(log);
  });

  const deps: WhitelistSyncDeps = {
    fetchRows: async () => {
      if (rowsOrError instanceof Error) {
        throw rowsOrError;
      }
      return rowsOrError;
    },
    listMembers: async () => members.map((m) => ({ ...m })),
    insertMembers,
    updateMember,
    markMembersAlumni,
    recordSyncLog,
    now: () => new Date('2026-12-01T02:00:00.000Z'),
  };

  return {
    deps,
    members,
    logs,
    spies: {
      insertMembers,
      updateMember,
      markMembersAlumni,
      recordSyncLog,
    },
  };
}

describe('parseWhitelistRows', () => {
  it('parses the 7-column sheet (STT, EMAIL, HỌ VÀ TÊN, CHỨC VỤ, BAN, LỚP, TRƯỜNG), defaults role to member, infers isBcn, and normalizes departments', () => {
    const rows = [
      ['STT', 'EMAIL', 'HỌ VÀ TÊN', 'CHỨC VỤ', 'BAN', 'LỚP', 'TRƯỜNG'],
      ['1', '  President@VNU.EDU.VN ', 'Nguyễn Chủ Nhiệm', 'Chủ nhiệm', 'Ban Chủ Nhiệm', 'K67-AI1', 'ĐH Công nghệ - ĐHQGHN'],
      ['2', 'vice@vnu.edu.vn', 'Trần Phó CN', 'Phó Chủ nhiệm', 'Ban Truyền Thông', 'K68-CS1', 'UET'],
      ['3', 'media@vnu.edu.vn', 'Lê Truyền Thông', 'Trưởng ban', 'TT', 'K68-IT2', 'UET'],
      ['4', 'deputy@vnu.edu.vn', 'Hoàng Phó Ban', 'Phó ban', 'Ban Thành Viên', 'K68-IT1', 'UET'],
      ['5', 'ctv@vnu.edu.vn', 'Vũ CTV', 'CTV', 'Ban Truyền Thông', 'K69-CS1', 'UET'],
      ['6', 'member@vnu.edu.vn', 'Phạm Thành Viên', 'Thành viên', 'Tiểu ban Chuyên môn', 'K69-AI2', 'UET'],
      ['7', '   ', 'Blank Email', 'Thành viên', 'TV', 'K69', 'UET'],
      ['8', 'not-an-email', 'Invalid Email', 'Thành viên', 'TV', 'K69', 'UET'],
      ['9', 'member@vnu.edu.vn', 'Phạm Thành Viên (Updated)', 'Thành viên', 'tv', 'K69-AI2', 'ĐH Công nghệ'],
    ];

    const parsed = parseWhitelistRows(rows);

    expect(parsed).toEqual([
      {
        email: 'president@vnu.edu.vn',
        fullName: 'Nguyễn Chủ Nhiệm',
        role: 'member',
        positionLabel: 'Chủ nhiệm',
        isBcn: true,
        department: 'Ban Chủ Nhiệm',
        cohortClassMajor: 'K67-AI1',
        school: 'ĐH Công nghệ - ĐHQGHN',
        generation: null,
        status: 'active',
      },
      {
        email: 'vice@vnu.edu.vn',
        fullName: 'Trần Phó CN',
        role: 'member',
        positionLabel: 'Phó Chủ nhiệm',
        isBcn: true,
        department: 'Ban Truyền Thông',
        cohortClassMajor: 'K68-CS1',
        school: 'UET',
        generation: null,
        status: 'active',
      },
      {
        email: 'media@vnu.edu.vn',
        fullName: 'Lê Truyền Thông',
        role: 'member',
        positionLabel: 'Trưởng ban',
        isBcn: true,
        department: 'Ban Truyền Thông',
        cohortClassMajor: 'K68-IT2',
        school: 'UET',
        generation: null,
        status: 'active',
      },
      {
        email: 'deputy@vnu.edu.vn',
        fullName: 'Hoàng Phó Ban',
        role: 'member',
        positionLabel: 'Phó ban',
        isBcn: true,
        department: 'Ban Thành Viên',
        cohortClassMajor: 'K68-IT1',
        school: 'UET',
        generation: null,
        status: 'active',
      },
      {
        email: 'ctv@vnu.edu.vn',
        fullName: 'Vũ CTV',
        role: 'member',
        positionLabel: 'CTV',
        isBcn: false,
        department: 'Ban Truyền Thông',
        cohortClassMajor: 'K69-CS1',
        school: 'UET',
        generation: null,
        status: 'active',
      },
      {
        email: 'member@vnu.edu.vn',
        fullName: 'Phạm Thành Viên (Updated)',
        role: 'member',
        positionLabel: 'Thành viên',
        isBcn: false,
        department: 'Ban Thành Viên',
        cohortClassMajor: 'K69-AI2',
        school: 'ĐH Công nghệ',
        generation: null,
        status: 'active',
      },
    ]);
  });

  it('always forces role = member even on legacy sheets with Vai trò/Role and maps legacy statuses', () => {
    const rows = [
      ['Email', 'Họ tên', 'Vai trò', 'Ban', 'Khóa/Gen', 'Trạng thái'],
      ['alice@vnu.edu.vn', 'Nguyễn Thị Alice', 'Editor', 'Truyền thông', 'K68', 'Hoạt động'],
      ['bob@vnu.edu.vn', 'Trần Văn Bob', 'Admin', 'Kỹ thuật', 'K67', 'Hoạt động'],
      ['charlie@vnu.edu.vn', 'Lê Charlie', 'Member', 'Nghiên cứu', 'K66', 'Cựu thành viên'],
      ['dave@vnu.edu.vn', 'Phạm Dave', '', 'Sự kiện', 'K65', 'Đã rời'],
    ];

    const parsed = parseWhitelistRows(rows);

    expect(parsed).toEqual([
      {
        email: 'alice@vnu.edu.vn',
        fullName: 'Nguyễn Thị Alice',
        role: 'member',
        positionLabel: null,
        isBcn: false,
        department: 'Ban Truyền Thông',
        cohortClassMajor: null,
        school: null,
        generation: 'K68',
        status: 'active',
      },
      {
        email: 'bob@vnu.edu.vn',
        fullName: 'Trần Văn Bob',
        role: 'member',
        positionLabel: null,
        isBcn: false,
        department: 'Ban Thành Viên · Tiểu ban Chuyên môn',
        cohortClassMajor: null,
        school: null,
        generation: 'K67',
        status: 'active',
      },
      {
        email: 'charlie@vnu.edu.vn',
        fullName: 'Lê Charlie',
        role: 'member',
        positionLabel: null,
        isBcn: false,
        department: 'Nghiên cứu',
        cohortClassMajor: null,
        school: null,
        generation: 'K66',
        status: 'alumni',
      },
      {
        email: 'dave@vnu.edu.vn',
        fullName: 'Phạm Dave',
        role: 'member',
        positionLabel: null,
        isBcn: false,
        department: 'Ban Thành Viên · Tiểu ban Tổ chức Sự kiện',
        cohortClassMajor: null,
        school: null,
        generation: 'K65',
        status: 'alumni',
      },
    ]);
  });

  it('returns empty array when sheet is empty, header-only, or missing Email column', () => {
    expect(parseWhitelistRows([])).toEqual([]);
    expect(parseWhitelistRows([['Email', 'Họ tên', 'Vai trò']])).toEqual([]);
    expect(parseWhitelistRows([['Họ tên', 'Ban'], ['Nguyễn Văn A', 'Kỹ thuật']])).toEqual([]);
  });
});

describe('syncWhitelist', () => {
  it('inserts new members as member role, updates profile/position fields, honors role_override/status_override/position_override/locked, and moves missing active members to alumni', async () => {
    const initialMembers: ExistingMemberSyncRecord[] = [
      makeExistingMember({
        id: 'm-role-override',
        email: 'bcn@vnu.edu.vn',
        fullName: 'Old BCN Name',
        role: 'editor',
        roleOverride: true,
        isBcn: true,
        positionLabel: 'Chủ nhiệm CLB',
        positionOverride: true,
        status: 'active',
        statusOverride: false,
      }),
      makeExistingMember({
        id: 'm-status-override',
        email: 'override-alumni@vnu.edu.vn',
        fullName: 'Override Alumni',
        role: 'member',
        roleOverride: false,
        status: 'alumni',
        statusOverride: true,
      }),
      makeExistingMember({
        id: 'm-locked',
        email: 'locked@vnu.edu.vn',
        fullName: 'Locked User',
        role: 'member',
        roleOverride: false,
        status: 'locked',
        statusOverride: false,
      }),
      makeExistingMember({
        id: 'm-missing-active',
        email: 'missing-active@vnu.edu.vn',
        fullName: 'Missing Active',
        status: 'active',
        statusOverride: false,
      }),
      makeExistingMember({
        id: 'm-missing-override',
        email: 'missing-override@vnu.edu.vn',
        fullName: 'Missing Override',
        status: 'active',
        statusOverride: true,
      }),
    ];

    const sheetRows = [
      ['STT', 'EMAIL', 'HỌ VÀ TÊN', 'CHỨC VỤ', 'BAN', 'LỚP', 'TRƯỜNG'],
      ['1', 'bcn@vnu.edu.vn', 'New BCN Name', 'Thành viên', 'Ban Thành Viên', 'K66-AI1', 'UET'],
      ['2', 'override-alumni@vnu.edu.vn', 'Override Alumni New', 'Trưởng ban', 'Ban Truyền Thông', 'K67-CS1', 'UET'],
      ['3', 'locked@vnu.edu.vn', 'Locked User New', 'Thành viên', 'Ban Thành Viên', 'K67-CS2', 'UET'],
      ['4', 'newbie@vnu.edu.vn', 'Thành viên Mới', 'Chủ nhiệm', 'Ban Truyền Thông', 'K69-AI1', 'ĐH Công nghệ'],
    ];

    const { deps, members, logs } = createMemorySyncDeps(initialMembers, sheetRows);

    const result = await syncWhitelist(deps, {
      triggeredBy: 'manual',
      adminId: 'admin-123',
    });

    expect(result).toEqual({
      ok: true,
      status: 'success',
      addedCount: 1,
      updatedCount: 3,
      movedToAlumniCount: 1,
      totalSheetMembers: 4,
      errorMessage: null,
    });

    // Preserves role, isBcn, and positionLabel when roleOverride = true and positionOverride = true
    const bcn = members.find((m) => m.email === 'bcn@vnu.edu.vn');
    expect(bcn).toMatchObject({
      fullName: 'New BCN Name',
      department: 'Ban Thành Viên',
      cohortClassMajor: 'K66-AI1',
      school: 'UET',
      role: 'editor',
      isBcn: true,
      positionLabel: 'Chủ nhiệm CLB',
      status: 'active',
    });

    // Preserves status when statusOverride = true, keeps role = member, and syncs positionLabel + isBcn
    const overrideAlumni = members.find((m) => m.email === 'override-alumni@vnu.edu.vn');
    expect(overrideAlumni).toMatchObject({
      fullName: 'Override Alumni New',
      role: 'member',
      positionLabel: 'Trưởng ban',
      isBcn: true,
      department: 'Ban Truyền Thông',
      status: 'alumni',
    });

    // Preserves status === 'locked' even when present in Sheet
    const locked = members.find((m) => m.email === 'locked@vnu.edu.vn');
    expect(locked).toMatchObject({
      fullName: 'Locked User New',
      status: 'locked',
    });

    // Moves missing active member (statusOverride = false) to alumni without deleting row
    const missingActive = members.find((m) => m.email === 'missing-active@vnu.edu.vn');
    expect(missingActive).toBeDefined();
    expect(missingActive?.status).toBe('alumni');

    // Does not downgrade missing active member when statusOverride = true
    const missingOverride = members.find((m) => m.email === 'missing-override@vnu.edu.vn');
    expect(missingOverride?.status).toBe('active');

    // Inserts new member with default role = member and auto-inferred isBcn = true
    const newbie = members.find((m) => m.email === 'newbie@vnu.edu.vn');
    expect(newbie).toMatchObject({
      fullName: 'Thành viên Mới',
      role: 'member',
      isBcn: true,
      positionLabel: 'Chủ nhiệm',
      status: 'active',
      department: 'Ban Truyền Thông',
      cohortClassMajor: 'K69-AI1',
      school: 'ĐH Công nghệ',
    });

    expect(logs).toEqual([
      {
        triggeredBy: 'manual',
        adminId: 'admin-123',
        status: 'success',
        addedCount: 1,
        updatedCount: 3,
        movedToAlumniCount: 1,
        errorMessage: null,
      },
    ]);
  });

  it('skips updateMember calls for unchanged members and updates changed members in bounded chunks', async () => {
    const unchangedMembers: ExistingMemberSyncRecord[] = [
      makeExistingMember({
        id: 'u-1',
        email: 'unchanged1@vnu.edu.vn',
        fullName: 'Unchanged One',
        role: 'member',
        roleOverride: false,
        status: 'active',
        statusOverride: false,
        department: 'Ban Thành Viên · Tiểu ban Chuyên môn',
        generation: 'K68',
      }),
      makeExistingMember({
        id: 'u-2',
        email: 'unchanged-override@vnu.edu.vn',
        fullName: 'Unchanged Override',
        role: 'editor',
        roleOverride: true,
        status: 'locked',
        statusOverride: false,
        department: 'Ban Truyền Thông',
        generation: 'K67',
      }),
    ];

    const changedMembers: ExistingMemberSyncRecord[] = Array.from({ length: 12 }, (_, idx) =>
      makeExistingMember({
        id: `c-${idx + 1}`,
        email: `changed${idx + 1}@vnu.edu.vn`,
        fullName: `Old Name ${idx + 1}`,
        role: 'member',
        roleOverride: false,
        status: 'active',
        statusOverride: false,
        department: 'Kỹ thuật',
        generation: 'K68',
      }),
    );

    const sheetRows = [
      ['Email', 'Họ tên', 'Vai trò', 'Ban', 'Khóa/Gen', 'Trạng thái'],
      ['unchanged1@vnu.edu.vn', 'Unchanged One', 'Member', 'Kỹ thuật', 'K68', 'Hoạt động'],
      // Sheet proposes Member/Hoạt động, but roleOverride=true and status='locked' preserve existing values -> no effective diff
      ['unchanged-override@vnu.edu.vn', 'Unchanged Override', 'Member', 'Truyền thông', 'K67', 'Hoạt động'],
      ...changedMembers.map((m, idx) => [
        m.email,
        `New Name ${idx + 1}`,
        'Member',
        'Kỹ thuật',
        'K68',
        'Hoạt động',
      ]),
    ];

    const { deps, spies } = createMemorySyncDeps([...unchangedMembers, ...changedMembers], sheetRows);

    const firstResult = await syncWhitelist(deps, { triggeredBy: 'cron' });
    expect(firstResult).toMatchObject({
      ok: true,
      addedCount: 0,
      updatedCount: 12,
      movedToAlumniCount: 0,
    });
    expect(spies.updateMember).toHaveBeenCalledTimes(12);
    const updatedIds = spies.updateMember.mock.calls.map(([call]) => call.id);
    expect(updatedIds).not.toContain('u-1');
    expect(updatedIds).not.toContain('u-2');

    // Second idempotent sync with exact same sheet rows must trigger 0 updateMember calls
    spies.updateMember.mockClear();
    const secondResult = await syncWhitelist(deps, { triggeredBy: 'cron' });
    expect(secondResult).toMatchObject({
      ok: true,
      addedCount: 0,
      updatedCount: 0,
      movedToAlumniCount: 0,
    });
    expect(spies.updateMember).not.toHaveBeenCalled();
  });

  it('fail-safe aborts with 0 DB mutations and logs failure when Google Sheets returns 0 valid rows', async () => {
    const initialMembers = [makeExistingMember({ id: 'm-1', status: 'active', statusOverride: false })];
    const { deps, members, logs, spies } = createMemorySyncDeps(initialMembers, [
      ['Email', 'Họ tên', 'Vai trò', 'Ban', 'Khóa/Gen', 'Trạng thái'],
    ]);

    const result = await syncWhitelist(deps, { triggeredBy: 'cron' });

    expect(result.ok).toBe(false);
    expect(result.status).toBe('failed');
    expect(result.movedToAlumniCount).toBe(0);
    expect(spies.insertMembers).not.toHaveBeenCalled();
    expect(spies.updateMember).not.toHaveBeenCalled();
    expect(spies.markMembersAlumni).not.toHaveBeenCalled();
    expect(members[0]?.status).toBe('active');
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      triggeredBy: 'cron',
      adminId: null,
      status: 'failed',
      addedCount: 0,
      updatedCount: 0,
      movedToAlumniCount: 0,
    });
    expect(logs[0]?.errorMessage).toBeTruthy();
  });

  it('fail-safe aborts with 0 DB mutations and logs failure when Google Sheets API throws', async () => {
    const initialMembers = [makeExistingMember({ id: 'm-1', status: 'active', statusOverride: false })];
    const { deps, members, logs, spies } = createMemorySyncDeps(
      initialMembers,
      new Error('Google Sheets API quota exceeded'),
    );

    const result = await syncWhitelist(deps, { triggeredBy: 'cron' });

    expect(result.ok).toBe(false);
    expect(result.status).toBe('failed');
    expect(result.errorMessage).toContain('Google Sheets API quota exceeded');
    expect(spies.insertMembers).not.toHaveBeenCalled();
    expect(spies.updateMember).not.toHaveBeenCalled();
    expect(spies.markMembersAlumni).not.toHaveBeenCalled();
    expect(members[0]?.status).toBe('active');
    expect(logs).toEqual([
      {
        triggeredBy: 'cron',
        adminId: null,
        status: 'failed',
        addedCount: 0,
        updatedCount: 0,
        movedToAlumniCount: 0,
        errorMessage: 'Google Sheets API quota exceeded',
      },
    ]);
  });
});

describe('fetchPrivateSheetRows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockJwtArgs.length = 0;
  });

  it('throws descriptive error when Google Sheets env vars are missing', async () => {
    mockGetServerEnv.mockReturnValue({
      GOOGLE_SERVICE_ACCOUNT_EMAIL: undefined,
      GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: undefined,
      GOOGLE_SHEETS_ID: undefined,
      GOOGLE_SHEETS_RANGE: 'Sheet1!A:F',
    });

    await expect(fetchPrivateSheetRows()).rejects.toThrow(/GOOGLE_SERVICE_ACCOUNT_EMAIL/);
  });

  it('authenticates with JWT using unescaped private key and spreadsheets.readonly scope', async () => {
    mockGetServerEnv.mockReturnValue({
      GOOGLE_SERVICE_ACCOUNT_EMAIL: 'svc@project.iam.gserviceaccount.com',
      GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: 'line1\\nline2\\nline3',
      GOOGLE_SHEETS_ID: 'private-sheet-id-123',
      GOOGLE_SHEETS_RANGE: 'Whitelist!A:F',
    });
    mockSheetsValuesGet.mockResolvedValue({
      data: {
        values: [
          ['Email', 'Họ tên'],
          ['member@vnu.edu.vn', 'Member'],
        ],
      },
    });

    const rows = await fetchPrivateSheetRows();

    expect(mockJwtArgs[0]).toEqual({
      email: 'svc@project.iam.gserviceaccount.com',
      key: 'line1\nline2\nline3',
      scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
    });
    expect(mockSheetsValuesGet).toHaveBeenCalledWith({
      spreadsheetId: 'private-sheet-id-123',
      range: 'Whitelist!A:F',
    });
    expect(rows).toEqual([
      ['Email', 'Họ tên'],
      ['member@vnu.edu.vn', 'Member'],
    ]);
  });
});

describe('whitelist sync API routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockJwtArgs.length = 0;
    mockGetServerEnv.mockReturnValue({
      CRON_SECRET: 'super-secret-cron-token-1234',
      GOOGLE_SERVICE_ACCOUNT_EMAIL: 'svc@project.iam.gserviceaccount.com',
      GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: 'key\\nline2',
      GOOGLE_SHEETS_ID: 'private-sheet-id',
      GOOGLE_SHEETS_RANGE: 'Sheet1!A:F',
    });
  });

  function mockSupabaseForRoute(existingMembers: Array<Record<string, unknown>> = []) {
    const syncLogInserts: Array<Record<string, unknown>> = [];
    const memberInserts: Array<Record<string, unknown>> = [];

    mockCreateSupabaseAdminClient.mockReturnValue({
      from: vi.fn((table: string) => {
        if (table === 'members') {
          return {
            select: vi.fn(() => {
              const chain = {
                order: vi.fn(() => chain),
                range: vi.fn(async () => ({ data: existingMembers, error: null })),
              };
              return chain;
            }),
            insert: vi.fn(async (rows: Array<Record<string, unknown>>) => {
              memberInserts.push(...rows);
              return { error: null };
            }),
            update: vi.fn(() => ({
              eq: vi.fn().mockResolvedValue({ error: null }),
              in: vi.fn().mockResolvedValue({ error: null }),
            })),
          };
        }
        if (table === 'whitelist_sync_logs') {
          return {
            insert: vi.fn(async (row: Record<string, unknown>) => {
              syncLogInserts.push(row);
              return { error: null };
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      }),
    });

    return { syncLogInserts, memberInserts };
  }

  it('cron GET and POST return 401 on missing or invalid Bearer CRON_SECRET', async () => {
    const missingGet = new Request('http://localhost/api/cron/sync-whitelist', { method: 'GET' });
    const wrongPost = new Request('http://localhost/api/cron/sync-whitelist', {
      method: 'POST',
      headers: { authorization: 'Bearer wrong-token' },
    });
    const wrongSchemeGet = new Request('http://localhost/api/cron/sync-whitelist', {
      method: 'GET',
      headers: { authorization: 'Basic super-secret-cron-token-1234' },
    });

    expect((await cronGet(missingGet)).status).toBe(401);
    expect((await cronPost(wrongPost)).status).toBe(401);
    expect((await cronGet(wrongSchemeGet)).status).toBe(401);
  });

  it('cron GET and POST return 200 on valid Bearer CRON_SECRET and run sync', async () => {
    mockSupabaseForRoute();
    mockSheetsValuesGet.mockResolvedValue({
      data: {
        values: [
          ['Email', 'Họ tên', 'Vai trò', 'Ban', 'Khóa/Gen', 'Trạng thái'],
          ['cron-user@vnu.edu.vn', 'Cron User', 'Member', 'Kỹ thuật', 'K68', 'Hoạt động'],
        ],
      },
    });

    const validGet = new Request('http://localhost/api/cron/sync-whitelist', {
      method: 'GET',
      headers: { authorization: 'Bearer super-secret-cron-token-1234' },
    });
    const validPost = new Request('http://localhost/api/cron/sync-whitelist', {
      method: 'POST',
      headers: { authorization: 'Bearer super-secret-cron-token-1234' },
    });

    const getRes = await cronGet(validGet);
    expect(getRes.status).toBe(200);
    const getBody = await getRes.json();
    expect(getBody.ok).toBe(true);
    expect(getBody.result.addedCount).toBe(1);
    expect(JSON.stringify(getBody)).not.toContain('private-sheet-id');
    expect(JSON.stringify(getBody)).not.toContain('cron-user@vnu.edu.vn');

    const postRes = await cronPost(validPost);
    expect(postRes.status).toBe(200);
    const postBody = await postRes.json();
    expect(postBody.ok).toBe(true);
  });

  it('cron returns 500 and logs failure without downgrading members when Sheet is empty', async () => {
    const { syncLogInserts } = mockSupabaseForRoute([
      {
        id: 'existing-1',
        email: 'active@vnu.edu.vn',
        full_name: 'Active Member',
        role: 'member',
        role_override: false,
        status: 'active',
        status_override: false,
        is_bcn: false,
        position_label: null,
        department: null,
        generation: null,
      },
    ]);
    mockSheetsValuesGet.mockResolvedValue({
      data: {
        values: [['Email', 'Họ tên', 'Vai trò', 'Ban', 'Khóa/Gen', 'Trạng thái']],
      },
    });

    const validGet = new Request('http://localhost/api/cron/sync-whitelist', {
      method: 'GET',
      headers: { authorization: 'Bearer super-secret-cron-token-1234' },
    });
    const res = await cronGet(validGet);
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.result.movedToAlumniCount).toBe(0);
    expect(syncLogInserts[0]).toMatchObject({
      triggered_by: 'cron',
      status: 'failed',
      moved_to_alumni_count: 0,
    });
  });

  it('admin manual sync POST enforces requireAdmin and runs manual sync', async () => {
    mockRequireAdmin.mockRejectedValueOnce(
      new AuthError('Yêu cầu đăng nhập quản trị', 401, 'ADMIN_UNAUTHENTICATED'),
    );
    const unauthRes = await adminSyncPost();
    expect(unauthRes.status).toBe(401);

    mockRequireAdmin.mockResolvedValueOnce({
      adminId: 'admin-1',
      username: 'root',
      isRoot: true,
    });
    const { syncLogInserts } = mockSupabaseForRoute();
    mockSheetsValuesGet.mockResolvedValue({
      data: {
        values: [
          ['Email', 'Họ tên', 'Vai trò', 'Ban', 'Khóa/Gen', 'Trạng thái'],
          ['manual-user@vnu.edu.vn', 'Manual User', 'Editor', 'Truyền thông', 'K68', 'Hoạt động'],
        ],
      },
    });

    const okRes = await adminSyncPost();
    expect(okRes.status).toBe(200);
    const okBody = await okRes.json();
    expect(okBody.ok).toBe(true);
    expect(okBody.result.addedCount).toBe(1);
    expect(syncLogInserts[0]).toMatchObject({
      triggered_by: 'manual',
      admin_id: 'admin-1',
      status: 'success',
    });
  });
});
