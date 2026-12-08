import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  mockGetCoreMemberSession,
  mockRequireAdminApiSession,
  mockSupabaseAdmin,
  mockInvalidateInternalCache,
} = vi.hoisted(() => ({
  mockGetCoreMemberSession: vi.fn(),
  mockRequireAdminApiSession: vi.fn(),
  mockSupabaseAdmin: {
    from: vi.fn(),
  },
  mockInvalidateInternalCache: vi.fn(),
}));

vi.mock('@/lib/cache/public-cache', () => ({
  cachedServerRead: vi.fn((_keys: string[], _tag: string, fn: () => Promise<unknown>) => fn()),
  invalidateInternalCache: mockInvalidateInternalCache,
  invalidatePublicCache: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createSupabaseAdminClient: vi.fn(() => mockSupabaseAdmin),
}));

vi.mock('@/modules/auth/member-session', async () => {
  const actual = await vi.importActual<typeof import('@/modules/auth/member-session')>(
    '@/modules/auth/member-session',
  );
  return {
    ...actual,
    getCoreMemberSession: mockGetCoreMemberSession,
  };
});

vi.mock('@/modules/admin-portal/gate', async () => {
  const actual = await vi.importActual<typeof import('@/modules/admin-portal/gate')>(
    '@/modules/admin-portal/gate',
  );
  return {
    ...actual,
    requireAdminApiSession: mockRequireAdminApiSession,
  };
});

import { POST as createAdminMemberPost } from '@/app/api/admin/members/route';
import { PATCH as patchAdminMember } from '@/app/api/admin/members/[id]/route';
import { POST as reviewAdminMemberPost } from '@/app/api/admin/members/[id]/review/route';
import { POST as updateOwnProfilePost } from '@/app/api/member/profile/route';
import { AuthError } from '@/modules/auth/guards';
import { memberProfileOnboardingSchema } from '@/modules/auth/member-profile';
import { needsMemberOnboarding, type CoreMemberSession } from '@/modules/auth/types';
import { clubOrgMemberUpsertSchema } from '@/modules/club/schemas';
import { syncWhitelist } from '@/modules/whitelist-sync/sync-service';

function makeSession(overrides: Partial<CoreMemberSession> = {}): CoreMemberSession {
  return {
    userId: 'member-1',
    email: 'an.nguyen@vnu.edu.vn',
    fullName: 'Nguyễn Văn An',
    role: 'member',
    status: 'active',
    isBcn: false,
    positionLabel: null,
    department: 'Ban Thành Viên',
    cohortClassMajor: 'K68 - CS1',
    school: 'ĐH Công nghệ - ĐHQGHN',
    bio: null,
    profileCompletedAt: null,
    profileReviewStatus: 'none',
    pendingProfile: null,
    ...overrides,
  };
}

describe('needsMemberOnboarding', () => {
  it('returns true only when active/alumni member has profileCompletedAt === null', () => {
    expect(needsMemberOnboarding(null)).toBe(false);
    expect(needsMemberOnboarding(undefined)).toBe(false);
    expect(needsMemberOnboarding(makeSession({ profileCompletedAt: undefined }))).toBe(false);
    expect(needsMemberOnboarding(makeSession({ status: 'locked', profileCompletedAt: null }))).toBe(
      false,
    );
    expect(
      needsMemberOnboarding(makeSession({ profileCompletedAt: '2026-12-07T00:00:00.000Z' })),
    ).toBe(false);
    expect(needsMemberOnboarding(makeSession({ profileCompletedAt: null }))).toBe(true);
    expect(needsMemberOnboarding(makeSession({ status: 'alumni', profileCompletedAt: null }))).toBe(
      true,
    );
  });
});

describe('POST /api/member/profile', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects unauthenticated callers with 401 and locked members with 403', async () => {
    mockGetCoreMemberSession.mockResolvedValueOnce(null);
    const unauthRes = await updateOwnProfilePost(
      new Request('http://localhost/api/member/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      }),
    );
    expect(unauthRes.status).toBe(401);

    mockGetCoreMemberSession.mockResolvedValueOnce(makeSession({ status: 'locked' }));
    const lockedRes = await updateOwnProfilePost(
      new Request('http://localhost/api/member/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      }),
    );
    expect(lockedRes.status).toBe(403);
  });

  it('validates onboarding fields via memberProfileOnboardingSchema (bio optional, but >=10 chars if provided)', async () => {
    const invalid = memberProfileOnboardingSchema.safeParse({
      fullName: 'A',
      cohortClassMajor: '',
      department: 'Ban Thành Viên',
      bio: 'Quá ngắn',
    });
    expect(invalid.success).toBe(false);

    const validNoBio = memberProfileOnboardingSchema.safeParse({
      fullName: 'Nguyễn Văn An',
      cohortClassMajor: 'K68 - CS1',
      school: 'ĐH Công nghệ - ĐHQGHN',
      department: 'Ban Thành Viên',
      bio: '   ',
    });
    expect(validNoBio.success).toBe(true);
    if (validNoBio.success) {
      expect(validNoBio.data.bio).toBeNull();
    }

    mockGetCoreMemberSession.mockResolvedValueOnce(makeSession());
    const badRes = await updateOwnProfilePost(
      new Request('http://localhost/api/member/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Nguyễn Văn An',
          cohortClassMajor: 'K68',
          department: 'Ban Thành Viên',
          bio: 'ngắn',
        }),
      }),
    );
    expect(badRes.status).toBe(400);
  });

  it('confirms without pending review when member makes no changes from Sheet data', async () => {
    mockGetCoreMemberSession.mockResolvedValueOnce(makeSession());

    const maybeSingleMock = vi.fn().mockResolvedValue({
      data: {
        full_name: 'Nguyễn Văn An',
        cohort_class_major: 'K68 - CS1',
        school: 'ĐH Công nghệ - ĐHQGHN',
        department: 'Ban Thành Viên',
        bio: null,
        profile_completed_at: '2026-12-08T10:00:00.000Z',
        profile_review_status: 'none',
        pending_profile_json: null,
      },
      error: null,
    });
    const selectMock = vi.fn(() => ({ maybeSingle: maybeSingleMock }));
    const eqMock = vi.fn(() => ({ select: selectMock }));
    const updateMock = vi.fn((_payload: Record<string, unknown>) => ({ eq: eqMock }));
    mockSupabaseAdmin.from.mockReturnValue({ update: updateMock });

    const response = await updateOwnProfilePost(
      new Request('http://localhost/api/member/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Nguyễn Văn An',
          cohortClassMajor: 'K68 - CS1',
          school: 'ĐH Công nghệ - ĐHQGHN',
          department: 'Ban Thành Viên',
          bio: null,
        }),
      }),
    );

    expect(response.status).toBe(200);
    const json = (await response.json()) as {
      ok: boolean;
      profile: { confirmedWithoutChanges: boolean; reviewStatus: string };
    };
    expect(json.ok).toBe(true);
    expect(json.profile.confirmedWithoutChanges).toBe(true);
    expect(json.profile.reviewStatus).toBe('none');
    const updatePayload = updateMock.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(updatePayload).toMatchObject({
      pending_profile_json: null,
      profile_review_status: 'none',
    });
    expect(typeof updatePayload.profile_completed_at).toBe('string');
  });

  it('stages supplemented/edited fields in pending_profile_json for Admin approval without overwriting Sheet columns', async () => {
    mockGetCoreMemberSession.mockResolvedValueOnce(makeSession());

    const maybeSingleMock = vi.fn().mockResolvedValue({
      data: {
        full_name: 'Nguyễn Văn An',
        cohort_class_major: 'K68 - CS1',
        school: 'ĐH Công nghệ - ĐHQGHN',
        department: 'Ban Thành Viên',
        bio: null,
        profile_completed_at: '2026-12-08T10:00:00.000Z',
        profile_review_status: 'pending',
        pending_profile_json: {
          fullName: 'Nguyễn Văn An (Sửa)',
          cohortClassMajor: 'K68 - CS1 - Khoa học máy tính',
          school: 'ĐH Công nghệ - ĐHQGHN',
          department: 'Ban Thành Viên · Tiểu ban Chuyên môn',
          bio: 'Quan tâm nghiên cứu LLM, NLP và xây dựng sản phẩm AI ứng dụng.',
          submittedAt: '2026-12-08T10:00:00.000Z',
        },
      },
      error: null,
    });
    const selectMock = vi.fn(() => ({ maybeSingle: maybeSingleMock }));
    const eqMock = vi.fn(() => ({ select: selectMock }));
    const updateMock = vi.fn((_payload: Record<string, unknown>) => ({ eq: eqMock }));
    mockSupabaseAdmin.from.mockReturnValue({ update: updateMock });

    const response = await updateOwnProfilePost(
      new Request('http://localhost/api/member/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Nguyễn Văn An (Sửa)',
          cohortClassMajor: 'K68 - CS1 - Khoa học máy tính',
          school: 'ĐH Công nghệ - ĐHQGHN',
          department: 'Ban Thành Viên · Tiểu ban Chuyên môn',
          bio: 'Quan tâm nghiên cứu LLM, NLP và xây dựng sản phẩm AI ứng dụng.',
          role: 'editor', // must never be trusted or forwarded
        }),
      }),
    );

    expect(response.status).toBe(200);
    const json = (await response.json()) as {
      ok: boolean;
      profile: {
        confirmedWithoutChanges: boolean;
        reviewStatus: string;
        fullName: string;
        pendingProfile: { fullName: string } | null;
      };
    };
    expect(json.ok).toBe(true);
    expect(json.profile.confirmedWithoutChanges).toBe(false);
    expect(json.profile.reviewStatus).toBe('pending');
    expect(json.profile.fullName).toBe('Nguyễn Văn An');
    expect(json.profile.pendingProfile?.fullName).toBe('Nguyễn Văn An (Sửa)');

    expect(mockSupabaseAdmin.from).toHaveBeenCalledWith('members');
    expect(eqMock).toHaveBeenCalledWith('id', 'member-1');
    const updatePayload = updateMock.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(updatePayload).not.toHaveProperty('role');
    expect(updatePayload).not.toHaveProperty('status');
    expect(updatePayload).not.toHaveProperty('is_bcn');
    expect(updatePayload).not.toHaveProperty('full_name');
    expect(updatePayload).not.toHaveProperty('department');
    expect(updatePayload.profile_review_status).toBe('pending');
    expect(typeof updatePayload.profile_completed_at).toBe('string');
    expect(mockInvalidateInternalCache).toHaveBeenCalledWith('member-auth', 'internal-directory');
  });
});

describe('POST /api/admin/members (manual add)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects unauthenticated (401) and non-admin (403) callers cleanly', async () => {
    mockRequireAdminApiSession.mockRejectedValueOnce(
      new AuthError('Unauthorized', 401, 'UNAUTHENTICATED'),
    );
    const unauthRes = await createAdminMemberPost(
      new Request('http://localhost/api/admin/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'newmember@vnu.edu.vn' }),
      }),
    );
    expect(unauthRes.status).toBe(401);

    mockRequireAdminApiSession.mockRejectedValueOnce(
      new AuthError('Forbidden', 403, 'ADMIN_REQUIRED'),
    );
    const response = await createAdminMemberPost(
      new Request('http://localhost/api/admin/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'newmember@vnu.edu.vn' }),
      }),
    );
    expect(response.status).toBe(403);
  });

  it('creates a manual member with role/status overrides and returns 409 on duplicate email', async () => {
    mockRequireAdminApiSession.mockResolvedValue({
      adminId: 'admin-1',
      username: 'rootadmin',
      isRoot: true,
    });

    const singleCreate = vi.fn().mockResolvedValue({
      data: {
        id: 'member-new-1',
        auth_user_id: null,
        email: 'newmember@vnu.edu.vn',
        full_name: '',
        role: 'member',
        role_override: true,
        status: 'active',
        status_override: true,
        is_bcn: false,
        position_label: null,
        department: 'Ban Truyền Thông',
        generation: null,
        cohort_class_major: 'K69 - CNTT',
        bio: null,
        profile_completed_at: null,
        last_synced_at: null,
        created_at: '2026-12-07T00:00:00.000Z',
        updated_at: '2026-12-07T00:00:00.000Z',
      },
      error: null,
    });
    const selectCreate = vi.fn(() => ({ single: singleCreate }));
    const insertCreate = vi.fn(() => ({ select: selectCreate }));
    mockSupabaseAdmin.from.mockReturnValueOnce({ insert: insertCreate });

    const createdRes = await createAdminMemberPost(
      new Request('http://localhost/api/admin/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'NewMember@VNU.EDU.VN',
          department: 'Ban Truyền Thông',
          cohortClassMajor: 'K69 - CNTT',
        }),
      }),
    );

    expect(createdRes.status).toBe(201);
    const createdJson = (await createdRes.json()) as {
      ok: boolean;
      member: { email: string; profileCompletedAt: string | null; roleOverride: boolean };
    };
    expect(createdJson.ok).toBe(true);
    expect(createdJson.member.email).toBe('newmember@vnu.edu.vn');
    expect(createdJson.member.profileCompletedAt).toBeNull();
    expect(createdJson.member.roleOverride).toBe(true);
    expect(mockInvalidateInternalCache).toHaveBeenCalledWith('member-auth', 'internal-directory');

    const singleDup = vi.fn().mockResolvedValue({
      data: null,
      error: { code: '23505', message: 'duplicate key value' },
    });
    const selectDup = vi.fn(() => ({ single: singleDup }));
    const insertDup = vi.fn(() => ({ select: selectDup }));
    mockSupabaseAdmin.from.mockReturnValueOnce({ insert: insertDup });

    const dupRes = await createAdminMemberPost(
      new Request('http://localhost/api/admin/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'newmember@vnu.edu.vn' }),
      }),
    );
    expect(dupRes.status).toBe(409);
  });
});

describe('syncWhitelist self-confirmed profile protection', () => {
  it('preserves user-confirmed fullName and department when profileCompletedAt is set', async () => {
    const updateMember = vi.fn(async () => undefined);
    const result = await syncWhitelist(
      {
        fetchRows: async () => [
          ['email', 'Họ và tên', 'role', 'status', 'department', 'generation'],
          ['an@vnu.edu.vn', 'Ten Cu Trong Sheet', 'member', 'active', 'Ban Cu', 'Gen 8'],
        ],
        listMembers: async () => [
          {
            id: 'm1',
            email: 'an@vnu.edu.vn',
            fullName: 'Nguyễn Văn An',
            role: 'member',
            roleOverride: false,
            status: 'active',
            statusOverride: false,
            isBcn: false,
            positionLabel: null,
            department: 'Ban Thành Viên · Tiểu ban Chuyên môn',
            generation: 'Gen 7',
            profileCompletedAt: '2026-12-07T01:00:00.000Z',
          },
        ],
        insertMembers: async () => undefined,
        updateMember,
        markMembersAlumni: async () => undefined,
        recordSyncLog: async () => undefined,
        now: () => new Date('2026-12-07T10:00:00.000Z'),
      },
      { triggeredBy: 'manual' },
    );

    expect(result.ok).toBe(true);
    expect(updateMember).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'm1',
        fullName: 'Nguyễn Văn An',
        department: 'Ban Thành Viên · Tiểu ban Chuyên môn',
        generation: 'Gen 8',
      }),
    );
  });

  it('backfills blank department on completed profiles while preserving fullName, and overwrites un-onboarded rows', async () => {
    const updateMember = vi.fn(async () => undefined);
    const result = await syncWhitelist(
      {
        fetchRows: async () => [
          ['email', 'Họ và tên', 'role', 'status', 'department', 'generation'],
          ['done-nodept@vnu.edu.vn', 'Ten Trong Sheet', 'member', 'active', 'Ban Truyền Thông', 'Gen 9'],
          ['pending@vnu.edu.vn', 'Tên Mới Từ Sheet', 'member', 'active', 'Ban Thành Viên', 'Gen 9'],
        ],
        listMembers: async () => [
          {
            id: 'm-done',
            email: 'done-nodept@vnu.edu.vn',
            fullName: 'Trần Minh Đã Xác Nhận',
            role: 'member',
            roleOverride: false,
            status: 'active',
            statusOverride: false,
            isBcn: false,
            positionLabel: null,
            department: null,
            generation: null,
            profileCompletedAt: '2026-12-07T02:00:00.000Z',
          },
          {
            id: 'm-pending',
            email: 'pending@vnu.edu.vn',
            fullName: 'Tên Cũ Chưa Xác Nhận',
            role: 'member',
            roleOverride: false,
            status: 'active',
            statusOverride: false,
            isBcn: false,
            positionLabel: null,
            department: 'Ban Cũ',
            generation: 'Gen 8',
            profileCompletedAt: null,
          },
        ],
        insertMembers: async () => undefined,
        updateMember,
        markMembersAlumni: async () => undefined,
        recordSyncLog: async () => undefined,
      },
      { triggeredBy: 'cron' },
    );

    expect(result.ok).toBe(true);
    expect(updateMember).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'm-done',
        fullName: 'Trần Minh Đã Xác Nhận',
        department: 'Ban Truyền Thông',
      }),
    );
    expect(updateMember).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'm-pending',
        fullName: 'Tên Mới Từ Sheet',
        department: 'Ban Thành Viên',
      }),
    );
  });
});

describe('admin PATCH member profile & optional org-member roleTitle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAdminApiSession.mockResolvedValue({ id: 'admin-1', username: 'rootadmin', isRoot: true });
  });

  it('allows admin PATCH /api/admin/members/[id] to fix member name, cohort, department, and bio', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({
      data: {
        id: 'member-fix-1',
        auth_user_id: 'auth-fix-1',
        email: 'fixme@vnu.edu.vn',
        full_name: 'Nguyễn Văn Đúng Tên',
        role: 'member',
        role_override: false,
        status: 'active',
        status_override: false,
        is_bcn: false,
        position_label: null,
        department: 'Ban Thành Viên · Tiểu ban Chuyên môn',
        generation: 'Gen 9',
        cohort_class_major: 'K68 · CS2 · Khoa học máy tính',
        bio: 'Nghiên cứu NLP và LLM',
        profile_completed_at: '2026-12-07T02:00:00.000Z',
        last_synced_at: null,
        created_at: '2026-12-07T00:00:00.000Z',
        updated_at: '2026-12-07T12:00:00.000Z',
      },
      error: null,
    });
    const selectPatch = vi.fn(() => ({ maybeSingle }));
    const eqPatch = vi.fn(() => ({ select: selectPatch }));
    const updatePatch = vi.fn(() => ({ eq: eqPatch }));
    mockSupabaseAdmin.from.mockReturnValueOnce({ update: updatePatch });

    const res = await patchAdminMember(
      new Request('http://localhost/api/admin/members/member-fix-1', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: '  Nguyễn Văn Đúng Tên  ',
          cohortClassMajor: 'K68 · CS2 · Khoa học máy tính',
          department: 'Ban Thành Viên · Tiểu ban Chuyên môn',
          bio: 'Nghiên cứu NLP và LLM',
        }),
      }),
      { params: Promise.resolve({ id: 'member-fix-1' }) },
    );

    expect(res.status).toBe(200);
    expect(updatePatch).toHaveBeenCalledWith(
      expect.objectContaining({
        full_name: 'Nguyễn Văn Đúng Tên',
        cohort_class_major: 'K68 · CS2 · Khoa học máy tính',
        department: 'Ban Thành Viên · Tiểu ban Chuyên môn',
        bio: 'Nghiên cứu NLP và LLM',
      }),
    );
    const json = (await res.json()) as {
      ok: boolean;
      member: { fullName: string; cohortClassMajor: string | null; department: string | null };
    };
    expect(json.ok).toBe(true);
    expect(json.member.fullName).toBe('Nguyễn Văn Đúng Tên');
    expect(json.member.cohortClassMajor).toBe('K68 · CS2 · Khoa học máy tính');
    expect(mockInvalidateInternalCache).toHaveBeenCalledWith('member-auth', 'internal-directory');
  });

  it('defaults blank or omitted roleTitle to Thành viên in clubOrgMemberUpsertSchema', () => {
    const omitted = clubOrgMemberUpsertSchema.parse({
      fullName: 'Trần Minh Thành',
      groupType: 'department',
      departmentName: 'Ban Truyền Thông · Tiểu ban Sự kiện',
    });
    const blank = clubOrgMemberUpsertSchema.parse({
      fullName: 'Lê Thu Hà',
      roleTitle: '   ',
      groupType: 'department',
      departmentName: 'Ban Thành Viên · Tiểu ban Kỹ thuật',
    });

    expect(omitted.roleTitle).toBe('Thành viên');
    expect(blank.roleTitle).toBe('Thành viên');
  });

  it('POST /api/admin/members/[id]/review approves or rejects pending member supplements and returns 400 when not pending', async () => {
    const pendingRow = {
      id: 'm-rev-1',
      auth_user_id: 'auth-rev-1',
      email: 'rev@vnu.edu.vn',
      full_name: 'Tên Gốc Sheet',
      role: 'member',
      role_override: false,
      status: 'active',
      status_override: false,
      is_bcn: false,
      position_label: 'Thành viên',
      position_override: false,
      department: 'Ban Thành Viên',
      generation: null,
      cohort_class_major: 'K68-CS1',
      school: 'ĐH Công nghệ',
      bio: null,
      profile_completed_at: '2026-12-08T01:00:00.000Z',
      pending_profile_json: {
        fullName: 'Tên Mới Đề Xuất',
        cohortClassMajor: 'K68-CS1 · KHMT',
        school: 'ĐH Công nghệ - ĐHQGHN',
        department: 'Ban Thành Viên · Tiểu ban Chuyên môn',
        bio: 'Nghiên cứu AI ứng dụng và Computer Vision.',
        submittedAt: '2026-12-08T02:00:00.000Z',
      },
      profile_review_status: 'pending',
      profile_review_note: null,
      last_synced_at: null,
      created_at: '2026-12-08T00:00:00.000Z',
      updated_at: '2026-12-08T02:00:00.000Z',
    };

    // 1. Approve
    const findMaybeSingle = vi.fn().mockResolvedValue({ data: pendingRow, error: null });
    const updateMaybeSingle = vi.fn().mockResolvedValue({
      data: {
        ...pendingRow,
        full_name: 'Tên Mới Đề Xuất',
        cohort_class_major: 'K68-CS1 · KHMT',
        school: 'ĐH Công nghệ - ĐHQGHN',
        department: 'Ban Thành Viên · Tiểu ban Chuyên môn',
        bio: 'Nghiên cứu AI ứng dụng và Computer Vision.',
        pending_profile_json: null,
        profile_review_status: 'approved',
      },
      error: null,
    });
    const updateMock = vi.fn(() => {
      const chain = {
        eq: vi.fn(() => chain),
        select: vi.fn(() => ({ maybeSingle: updateMaybeSingle })),
      };
      return chain;
    });
    mockSupabaseAdmin.from
      .mockReturnValueOnce({
        select: vi.fn(() => ({ eq: vi.fn(() => ({ maybeSingle: findMaybeSingle })) })),
      })
      .mockReturnValueOnce({ update: updateMock });

    const approveRes = await reviewAdminMemberPost(
      new Request('http://localhost/api/admin/members/m-rev-1/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'approve' }),
      }),
      { params: Promise.resolve({ id: 'm-rev-1' }) },
    );

    expect(approveRes.status).toBe(200);
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        full_name: 'Tên Mới Đề Xuất',
        department: 'Ban Thành Viên · Tiểu ban Chuyên môn',
        pending_profile_json: null,
        profile_review_status: 'approved',
      }),
    );

    // 2. Reject
    const rejectMaybeSingle = vi.fn().mockResolvedValue({
      data: {
        ...pendingRow,
        pending_profile_json: null,
        profile_review_status: 'rejected',
        profile_review_note: 'Sai tên lớp',
      },
      error: null,
    });
    const rejectUpdateMock = vi.fn((_payload: Record<string, unknown>) => {
      const chain = {
        eq: vi.fn(() => chain),
        select: vi.fn(() => ({ maybeSingle: rejectMaybeSingle })),
      };
      return chain;
    });
    mockSupabaseAdmin.from
      .mockReturnValueOnce({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({ maybeSingle: vi.fn().mockResolvedValue({ data: pendingRow, error: null }) })),
        })),
      })
      .mockReturnValueOnce({ update: rejectUpdateMock });

    const rejectRes = await reviewAdminMemberPost(
      new Request('http://localhost/api/admin/members/m-rev-1/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'reject', note: 'Sai tên lớp' }),
      }),
      { params: Promise.resolve({ id: 'm-rev-1' }) },
    );

    expect(rejectRes.status).toBe(200);
    const rejectUpdatePayload = rejectUpdateMock.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(rejectUpdatePayload).not.toHaveProperty('full_name');
    expect(rejectUpdatePayload).toMatchObject({
      pending_profile_json: null,
      profile_review_status: 'rejected',
      profile_review_note: 'Sai tên lớp',
    });

    // 3. Not pending -> 400
    mockSupabaseAdmin.from.mockReturnValueOnce({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn().mockResolvedValue({
            data: { ...pendingRow, profile_review_status: 'none', pending_profile_json: null },
            error: null,
          }),
        })),
      })),
    });

    const notPendingRes = await reviewAdminMemberPost(
      new Request('http://localhost/api/admin/members/m-rev-1/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'approve' }),
      }),
      { params: Promise.resolve({ id: 'm-rev-1' }) },
    );
    expect(notPendingRes.status).toBe(400);
  });
});
