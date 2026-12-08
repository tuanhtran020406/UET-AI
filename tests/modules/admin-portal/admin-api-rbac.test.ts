import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  mockRequireAdmin,
  mockRequireRootAdmin,
  mockGetCoreMemberSession,
  mockGetCoreAdminSession,
  mockSetAdminSessionCookie,
  mockClearAdminSessionCookie,
  mockCreateAdminSessionToken,
  mockCreateAdminAuthService,
  mockCreateSupabaseAdminAccountRepo,
  mockAdminAccountRepo,
  mockSupabaseAdmin,
  mockListAdminMembers,
  mockListWhitelistSyncLogs,
  mockUpdateAdminMember,
  mockFindAdminMemberById,
  mockAdminAuthService,
} = vi.hoisted(() => {
  const service = {
    authenticateAdmin: vi.fn(),
    recoverRootAdminPassword: vi.fn(),
    createSubAdmin: vi.fn(),
    toggleSubAdminActive: vi.fn(),
    deleteSubAdmin: vi.fn(),
    resetSubAdminTotp: vi.fn(),
    updateRootRecoveryConfig: vi.fn(),
    changeOwnPassword: vi.fn(),
    enableOwnTotp: vi.fn(),
    disableOwnTotp: vi.fn(),
    listAdminAccounts: vi.fn(),
  };

  const accountRepo = {
    findById: vi.fn(),
  };

  const supabaseAdmin = {
    from: vi.fn(),
  };

  return {
    mockRequireAdmin: vi.fn(),
    mockRequireRootAdmin: vi.fn(),
    mockGetCoreMemberSession: vi.fn(),
    mockGetCoreAdminSession: vi.fn(),
    mockSetAdminSessionCookie: vi.fn(),
    mockClearAdminSessionCookie: vi.fn(),
    mockCreateAdminSessionToken: vi.fn(),
    mockCreateAdminAuthService: vi.fn(() => service),
    mockCreateSupabaseAdminAccountRepo: vi.fn(() => accountRepo),
    mockAdminAccountRepo: accountRepo,
    mockSupabaseAdmin: supabaseAdmin,
    mockListAdminMembers: vi.fn(),
    mockListWhitelistSyncLogs: vi.fn(),
    mockUpdateAdminMember: vi.fn(),
    mockFindAdminMemberById: vi.fn(),
    mockAdminAuthService: service,
  };
});

vi.mock('@/lib/supabase/admin', () => ({
  createSupabaseAdminClient: vi.fn(() => mockSupabaseAdmin),
}));

vi.mock('@/modules/auth/guards', async () => {
  const actual = await vi.importActual<typeof import('@/modules/auth/guards')>(
    '@/modules/auth/guards',
  );
  return {
    ...actual,
    requireAdmin: mockRequireAdmin,
    requireRootAdmin: mockRequireRootAdmin,
  };
});

vi.mock('@/modules/auth/member-session', () => ({
  getCoreMemberSession: mockGetCoreMemberSession,
}));

vi.mock('@/modules/admin-auth/session', async () => {
  const actual = await vi.importActual<typeof import('@/modules/admin-auth/session')>(
    '@/modules/admin-auth/session',
  );
  return {
    ...actual,
    getCoreAdminSession: mockGetCoreAdminSession,
    setAdminSessionCookie: mockSetAdminSessionCookie,
    clearAdminSessionCookie: mockClearAdminSessionCookie,
    createAdminSessionToken: mockCreateAdminSessionToken,
  };
});

vi.mock('@/modules/admin-auth/service', async () => {
  const actual = await vi.importActual<typeof import('@/modules/admin-auth/service')>(
    '@/modules/admin-auth/service',
  );
  return {
    ...actual,
    createAdminAuthService: mockCreateAdminAuthService,
    createSupabaseAdminAccountRepo: mockCreateSupabaseAdminAccountRepo,
  };
});

vi.mock('@/modules/admin-portal/gate', async () => {
  const actual = await vi.importActual<typeof import('@/modules/admin-portal/gate')>(
    '@/modules/admin-portal/gate',
  );
  return {
    ...actual,
    listAdminMembers: mockListAdminMembers,
    listWhitelistSyncLogs: mockListWhitelistSyncLogs,
    updateAdminMember: mockUpdateAdminMember,
    findAdminMemberById: mockFindAdminMemberById,
  };
});

import { AuthError } from '@/modules/auth/guards';
import { AdminAuthError } from '@/modules/admin-auth/service';
import { ADMIN_SESSION_COOKIE_NAME } from '@/modules/admin-auth/session';
import {
  isMatchingAdminGateSegment,
  requireAdminApiSession,
} from '@/modules/admin-portal/gate';
import { GET as getMembers } from '@/app/api/admin/members/route';
import { PATCH as patchMember } from '@/app/api/admin/members/[id]/route';
import { GET as getAccounts, POST as postAccount } from '@/app/api/admin/accounts/route';
import {
  PATCH as patchAccount,
  DELETE as deleteAccount,
} from '@/app/api/admin/accounts/[id]/route';
import { POST as loginAdmin } from '@/app/api/admin/auth/login/route';
import { POST as logoutAdmin } from '@/app/api/admin/auth/logout/route';
import { POST as recoverAdmin } from '@/app/api/admin/auth/recovery/route';
import { POST as securityAdmin } from '@/app/api/admin/auth/security/route';

describe('isMatchingAdminGateSegment', () => {
  it('matches exact configured ADMIN_GATE_SEGMENT and rejects lookalikes or trailing slashes', () => {
    const env = { ADMIN_GATE_SEGMENT: 'system-gate-admin' };
    expect(isMatchingAdminGateSegment('system-gate-admin', env)).toBe(true);
    expect(isMatchingAdminGateSegment('admin', env)).toBe(false);
    expect(isMatchingAdminGateSegment('wp-admin', env)).toBe(false);
    expect(isMatchingAdminGateSegment('system-gate-admin/', env)).toBe(false);
    expect(isMatchingAdminGateSegment('', env)).toBe(false);
  });
});

describe('Admin Members API RBAC & Overrides', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAdminAccountRepo.findById.mockResolvedValue({
      id: 'admin-1',
      username: 'rootadmin',
      passwordHash: 'hash',
      isRoot: true,
      isActive: true,
      totpSecretEncrypted: null,
      totpEnabled: false,
      securityQuestions: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('GET /api/admin/members returns 401 for guest and 403 for member/editor, and returns members + syncLogs for admin', async () => {
    // 1. Guest -> 401
    mockRequireAdmin.mockRejectedValueOnce(
      new AuthError('Yêu cầu đăng nhập quản trị', 401, 'ADMIN_UNAUTHENTICATED'),
    );
    mockGetCoreMemberSession.mockResolvedValueOnce(null);

    const guestRes = await getMembers();
    expect(guestRes.status).toBe(401);

    // 2. Member -> 403
    mockRequireAdmin.mockRejectedValueOnce(
      new AuthError('Yêu cầu đăng nhập quản trị', 401, 'ADMIN_UNAUTHENTICATED'),
    );
    mockGetCoreMemberSession.mockResolvedValueOnce({
      userId: 'm-1',
      email: 'member@vnu.edu.vn',
      fullName: 'Member',
      role: 'member',
      status: 'active',
      isBcn: false,
      positionLabel: null,
    });

    const memberRes = await getMembers();
    expect(memberRes.status).toBe(403);

    // 3. Editor -> 403
    mockRequireAdmin.mockRejectedValueOnce(
      new AuthError('Yêu cầu đăng nhập quản trị', 401, 'ADMIN_UNAUTHENTICATED'),
    );
    mockGetCoreMemberSession.mockResolvedValueOnce({
      userId: 'm-2',
      email: 'editor@vnu.edu.vn',
      fullName: 'Editor',
      role: 'editor',
      status: 'active',
      isBcn: false,
      positionLabel: null,
    });

    const editorRes = await getMembers();
    expect(editorRes.status).toBe(403);

    // 4. Admin -> 200 with members & syncLogs
    mockRequireAdmin.mockResolvedValueOnce({
      adminId: 'admin-1',
      username: 'rootadmin',
      isRoot: true,
    });
    const fakeMembers = [
      {
        id: 'm-1',
        authUserId: 'u-1',
        email: 'member@vnu.edu.vn',
        fullName: 'Nguyen Van A',
        role: 'member',
        roleOverride: false,
        status: 'active',
        statusOverride: false,
        isBcn: false,
        positionLabel: null,
        department: 'Ban Học thuật',
        generation: 'Gen 5',
        lastSyncedAt: '2026-03-01T00:00:00.000Z',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-03-01T00:00:00.000Z',
      },
    ];
    const fakeLogs = [
      {
        id: 'log-1',
        triggeredBy: 'manual',
        adminId: 'admin-1',
        status: 'success',
        addedCount: 1,
        updatedCount: 0,
        movedToAlumniCount: 0,
        errorMessage: null,
        createdAt: '2026-03-01T00:00:00.000Z',
      },
    ];
    mockListAdminMembers.mockResolvedValueOnce(fakeMembers);
    mockListWhitelistSyncLogs.mockResolvedValueOnce(fakeLogs);

    const adminRes = await getMembers();
    expect(adminRes.status).toBe(200);
    const body = await adminRes.json();
    expect(body).toEqual({
      ok: true,
      members: fakeMembers,
      syncLogs: fakeLogs,
    });
  });

  it('PATCH /api/admin/members/[id] enforces requireAdmin, validates fields, updates overrides, and supports resetOverrides', async () => {
    // Unauthorized
    mockRequireAdmin.mockRejectedValueOnce(
      new AuthError('Yêu cầu đăng nhập quản trị', 401, 'ADMIN_UNAUTHENTICATED'),
    );
    mockGetCoreMemberSession.mockResolvedValueOnce(null);

    const unauthRes = await patchMember(
      new Request('https://uet-ai.vn/api/admin/members/m-1', {
        method: 'PATCH',
        body: JSON.stringify({ role: 'editor' }),
      }),
      { params: Promise.resolve({ id: 'm-1' }) },
    );
    expect(unauthRes.status).toBe(401);

    // Invalid payload
    mockRequireAdmin.mockResolvedValueOnce({
      adminId: 'admin-1',
      username: 'rootadmin',
      isRoot: true,
    });
    const badRes = await patchMember(
      new Request('https://uet-ai.vn/api/admin/members/m-1', {
        method: 'PATCH',
        body: JSON.stringify({ role: 'superadmin' }),
      }),
      { params: Promise.resolve({ id: 'm-1' }) },
    );
    expect(badRes.status).toBe(400);

    // Valid override update
    mockRequireAdmin.mockResolvedValueOnce({
      adminId: 'admin-1',
      username: 'rootadmin',
      isRoot: true,
    });
    mockUpdateAdminMember.mockResolvedValueOnce({
      id: 'm-1',
      role: 'editor',
      roleOverride: true,
      positionLabel: 'Trưởng ban Kỹ thuật',
      isBcn: true,
      status: 'active',
      statusOverride: true,
    });

    const updateRes = await patchMember(
      new Request('https://uet-ai.vn/api/admin/members/m-1', {
        method: 'PATCH',
        body: JSON.stringify({
          role: 'editor',
          roleOverride: true,
          positionLabel: 'Trưởng ban Kỹ thuật',
          isBcn: true,
          status: 'active',
          statusOverride: true,
        }),
      }),
      { params: Promise.resolve({ id: 'm-1' }) },
    );
    expect(updateRes.status).toBe(200);
    expect(mockUpdateAdminMember).toHaveBeenCalledWith('m-1', {
      role: 'editor',
      roleOverride: true,
      positionLabel: 'Trưởng ban Kỹ thuật',
      isBcn: true,
      status: 'active',
      statusOverride: true,
    });

    // Reset overrides ("Đồng bộ lại theo Sheet")
    mockRequireAdmin.mockResolvedValueOnce({
      adminId: 'admin-1',
      username: 'rootadmin',
      isRoot: true,
    });
    mockUpdateAdminMember.mockResolvedValueOnce({
      id: 'm-1',
      role: 'editor',
      roleOverride: false,
      status: 'active',
      statusOverride: false,
    });

    const resetRes = await patchMember(
      new Request('https://uet-ai.vn/api/admin/members/m-1', {
        method: 'PATCH',
        body: JSON.stringify({ resetOverrides: true }),
      }),
      { params: Promise.resolve({ id: 'm-1' }) },
    );
    expect(resetRes.status).toBe(200);
    expect(mockUpdateAdminMember).toHaveBeenCalledWith('m-1', {
      resetOverrides: true,
    });
  });

  it('allows only Root Admin to revoke editor role, rejecting Sub-admin with 403 ROOT_ADMIN_REQUIRED', async () => {
    // Sub-admin active in DB
    mockRequireAdmin.mockResolvedValue({
      adminId: 'sub-1',
      username: 'subadmin',
      isRoot: false,
    });
    mockAdminAccountRepo.findById.mockResolvedValue({
      id: 'sub-1',
      username: 'subadmin',
      passwordHash: 'hash',
      isRoot: false,
      isActive: true,
      totpSecretEncrypted: null,
      totpEnabled: false,
      securityQuestions: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    // Sub-admin CAN promote a member to editor
    mockUpdateAdminMember.mockResolvedValueOnce({ id: 'm-1', role: 'editor', roleOverride: true });
    const grantRes = await patchMember(
      new Request('https://uet-ai.vn/api/admin/members/m-1', {
        method: 'PATCH',
        body: JSON.stringify({ role: 'editor' }),
      }),
      { params: Promise.resolve({ id: 'm-1' }) },
    );
    expect(grantRes.status).toBe(200);

    // Sub-admin CANNOT revoke an existing editor back to member
    mockFindAdminMemberById.mockResolvedValueOnce({ id: 'm-1', role: 'editor' });
    const revokeBySubRes = await patchMember(
      new Request('https://uet-ai.vn/api/admin/members/m-1', {
        method: 'PATCH',
        body: JSON.stringify({ role: 'member' }),
      }),
      { params: Promise.resolve({ id: 'm-1' }) },
    );
    expect(revokeBySubRes.status).toBe(403);

    // Sub-admin CANNOT resetOverrides on an existing editor
    mockFindAdminMemberById.mockResolvedValueOnce({ id: 'm-1', role: 'editor' });
    const resetBySubRes = await patchMember(
      new Request('https://uet-ai.vn/api/admin/members/m-1', {
        method: 'PATCH',
        body: JSON.stringify({ resetOverrides: true }),
      }),
      { params: Promise.resolve({ id: 'm-1' }) },
    );
    expect(resetBySubRes.status).toBe(403);

    // Root Admin CAN revoke editor back to member anytime
    mockRequireAdmin.mockResolvedValueOnce({
      adminId: 'admin-1',
      username: 'rootadmin',
      isRoot: true,
    });
    mockAdminAccountRepo.findById.mockResolvedValueOnce({
      id: 'admin-1',
      username: 'rootadmin',
      passwordHash: 'hash',
      isRoot: true,
      isActive: true,
      totpSecretEncrypted: null,
      totpEnabled: false,
      securityQuestions: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    mockUpdateAdminMember.mockResolvedValueOnce({ id: 'm-1', role: 'member', roleOverride: true });
    const revokeByRootRes = await patchMember(
      new Request('https://uet-ai.vn/api/admin/members/m-1', {
        method: 'PATCH',
        body: JSON.stringify({ role: 'member' }),
      }),
      { params: Promise.resolve({ id: 'm-1' }) },
    );
    expect(revokeByRootRes.status).toBe(200);
  });
});

describe('Admin Accounts API Root-Only RBAC', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects unauthenticated/member/editor with 401 and sub-admin with 403 on GET/POST/PATCH/DELETE', async () => {
    // Unauthenticated / member / editor (requireRootAdmin throws 401)
    mockRequireRootAdmin.mockRejectedValue(
      new AuthError('Yêu cầu đăng nhập quản trị', 401, 'ADMIN_UNAUTHENTICATED'),
    );

    const get401 = await getAccounts();
    expect(get401.status).toBe(401);

    const post401 = await postAccount(
      new Request('https://uet-ai.vn/api/admin/accounts', {
        method: 'POST',
        body: JSON.stringify({ username: 'sub1', password: 'password123' }),
      }),
    );
    expect(post401.status).toBe(401);

    const patch401 = await patchAccount(
      new Request('https://uet-ai.vn/api/admin/accounts/sub-1', {
        method: 'PATCH',
        body: JSON.stringify({ isActive: false }),
      }),
      { params: Promise.resolve({ id: 'sub-1' }) },
    );
    expect(patch401.status).toBe(401);

    const delete401 = await deleteAccount(
      new Request('https://uet-ai.vn/api/admin/accounts/sub-1', { method: 'DELETE' }),
      { params: Promise.resolve({ id: 'sub-1' }) },
    );
    expect(delete401.status).toBe(401);

    // Sub-admin (isRoot: false -> requireRootAdmin throws 403)
    mockRequireRootAdmin.mockRejectedValue(
      new AuthError('Chỉ Root Admin mới có quyền thực hiện thao tác này', 403, 'ROOT_ADMIN_REQUIRED'),
    );

    const post403 = await postAccount(
      new Request('https://uet-ai.vn/api/admin/accounts', {
        method: 'POST',
        body: JSON.stringify({ username: 'sub1', password: 'password123' }),
      }),
    );
    expect(post403.status).toBe(403);

    const patch403 = await patchAccount(
      new Request('https://uet-ai.vn/api/admin/accounts/sub-1', {
        method: 'PATCH',
        body: JSON.stringify({ isActive: false }),
      }),
      { params: Promise.resolve({ id: 'sub-1' }) },
    );
    expect(patch403.status).toBe(403);

    const delete403 = await deleteAccount(
      new Request('https://uet-ai.vn/api/admin/accounts/sub-1', { method: 'DELETE' }),
      { params: Promise.resolve({ id: 'sub-1' }) },
    );
    expect(delete403.status).toBe(403);
  });

  it('allows Root Admin (isRoot: true) to create, update, and delete sub-admin accounts', async () => {
    const rootActor = { adminId: 'root-1', username: 'rootadmin', isRoot: true };
    mockRequireRootAdmin.mockResolvedValue(rootActor);

    mockAdminAuthService.createSubAdmin.mockResolvedValueOnce({
      id: 'sub-1',
      username: 'subadmin1',
      isRoot: false,
      isActive: true,
      totpEnabled: false,
      hasRecoveryQuestions: false,
      createdAt: '2026-03-01T00:00:00.000Z',
      updatedAt: '2026-03-01T00:00:00.000Z',
    });

    const createRes = await postAccount(
      new Request('https://uet-ai.vn/api/admin/accounts', {
        method: 'POST',
        body: JSON.stringify({ username: 'subadmin1', password: 'Password@123' }),
      }),
    );
    expect(createRes.status).toBe(201);
    expect(mockAdminAuthService.createSubAdmin).toHaveBeenCalledWith(rootActor, {
      username: 'subadmin1',
      password: 'Password@123',
    });

    mockAdminAuthService.toggleSubAdminActive.mockResolvedValueOnce({
      id: 'sub-1',
      username: 'subadmin1',
      isRoot: false,
      isActive: false,
      totpEnabled: false,
      hasRecoveryQuestions: false,
      createdAt: '2026-03-01T00:00:00.000Z',
      updatedAt: '2026-03-01T00:00:00.000Z',
    });

    const patchRes = await patchAccount(
      new Request('https://uet-ai.vn/api/admin/accounts/sub-1', {
        method: 'PATCH',
        body: JSON.stringify({ isActive: false }),
      }),
      { params: Promise.resolve({ id: 'sub-1' }) },
    );
    expect(patchRes.status).toBe(200);
    expect(mockAdminAuthService.toggleSubAdminActive).toHaveBeenCalledWith(rootActor, {
      targetAdminId: 'sub-1',
      isActive: false,
    });

    mockAdminAuthService.deleteSubAdmin.mockResolvedValueOnce({ deletedId: 'sub-1' });
    const delRes = await deleteAccount(
      new Request('https://uet-ai.vn/api/admin/accounts/sub-1', { method: 'DELETE' }),
      { params: Promise.resolve({ id: 'sub-1' }) },
    );
    expect(delRes.status).toBe(200);
    expect(mockAdminAuthService.deleteSubAdmin).toHaveBeenCalledWith(rootActor, {
      targetAdminId: 'sub-1',
    });
  });
});

describe('Admin Auth Login & Recovery API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAdminAccountRepo.findById.mockResolvedValue({
      id: 'root-1',
      username: 'rootadmin',
      passwordHash: 'hash',
      isRoot: true,
      isActive: true,
      totpSecretEncrypted: null,
      totpEnabled: false,
      securityQuestions: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('POST /api/admin/auth/login sets admin session cookie on success and maps 401/429 on failure/rate-limit', async () => {
    const session = { adminId: 'root-1', username: 'rootadmin', isRoot: true };
    mockAdminAuthService.authenticateAdmin.mockResolvedValueOnce(session);
    mockCreateAdminSessionToken.mockResolvedValueOnce('signed-jwt-token');

    const okRes = await loginAdmin(
      new Request('https://uet-ai.vn/api/admin/auth/login', {
        method: 'POST',
        headers: { 'x-forwarded-for': '203.0.113.10, 10.0.0.1' },
        body: JSON.stringify({ username: 'rootadmin', password: 'SecretPassword123', totpCode: '123456' }),
      }),
    );

    expect(okRes.status).toBe(200);
    expect(mockAdminAuthService.authenticateAdmin).toHaveBeenCalledWith({
      username: 'rootadmin',
      password: 'SecretPassword123',
      totpCode: '123456',
      rateLimitKey: 'login:203.0.113.10:rootadmin',
    });
    expect(mockCreateAdminSessionToken).toHaveBeenCalledWith(session, {
      sessionFingerprint: expect.any(String),
    });
    expect(mockSetAdminSessionCookie).toHaveBeenCalledWith('signed-jwt-token');
    expect(ADMIN_SESSION_COOKIE_NAME).toBe('uet_ai_admin_session');

    // Invalid credentials -> 401
    mockAdminAuthService.authenticateAdmin.mockRejectedValueOnce(
      new AdminAuthError('Invalid admin credentials', 401, 'INVALID_CREDENTIALS'),
    );
    const badRes = await loginAdmin(
      new Request('https://uet-ai.vn/api/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: 'rootadmin', password: 'wrong' }),
      }),
    );
    expect(badRes.status).toBe(401);

    // Rate limited -> 429
    mockAdminAuthService.authenticateAdmin.mockRejectedValueOnce(
      new AdminAuthError('Too many failed login attempts', 429, 'RATE_LIMITED'),
    );
    const rateRes = await loginAdmin(
      new Request('https://uet-ai.vn/api/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: 'rootadmin', password: 'wrong' }),
      }),
    );
    expect(rateRes.status).toBe(429);
  });

  it('POST /api/admin/auth/recovery calls recoverRootAdminPassword and maps success/401/429 cleanly', async () => {
    mockAdminAuthService.recoverRootAdminPassword.mockResolvedValueOnce({
      recovered: true,
      adminId: 'root-1',
    });

    const okRes = await recoverAdmin(
      new Request('https://uet-ai.vn/api/admin/auth/recovery', {
        method: 'POST',
        headers: { 'x-forwarded-for': '198.51.100.7' },
        body: JSON.stringify({
          username: 'rootadmin',
          securityAnswers: ['ans1', 'ans2', 'ans3'],
          recoveryCode: 'ABCD-1234',
          newPassword: 'NewStrongPassword123',
        }),
      }),
    );

    expect(okRes.status).toBe(200);
    expect(mockAdminAuthService.recoverRootAdminPassword).toHaveBeenCalledWith({
      username: 'rootadmin',
      securityAnswers: ['ans1', 'ans2', 'ans3'],
      recoveryCode: 'ABCD-1234',
      newPassword: 'NewStrongPassword123',
      rateLimitKey: 'recovery:198.51.100.7:rootadmin',
      loginRateLimitKey: 'login:198.51.100.7:rootadmin',
    });

    // Wrong recovery answers/code -> 401
    mockAdminAuthService.recoverRootAdminPassword.mockRejectedValueOnce(
      new AdminAuthError('Root recovery verification failed', 401, 'RECOVERY_FAILED'),
    );
    const failRes = await recoverAdmin(
      new Request('https://uet-ai.vn/api/admin/auth/recovery', {
        method: 'POST',
        body: JSON.stringify({
          securityAnswers: ['a', 'b', 'c'],
          recoveryCode: 'WRONG',
          newPassword: 'NewStrongPassword123',
        }),
      }),
    );
    expect(failRes.status).toBe(401);

    // Rate limited -> 429
    mockAdminAuthService.recoverRootAdminPassword.mockRejectedValueOnce(
      new AdminAuthError('Too many failed recovery attempts', 429, 'RATE_LIMITED'),
    );
    const limitRes = await recoverAdmin(
      new Request('https://uet-ai.vn/api/admin/auth/recovery', {
        method: 'POST',
        body: JSON.stringify({
          securityAnswers: ['a', 'b', 'c'],
          recoveryCode: 'WRONG',
          newPassword: 'NewStrongPassword123',
        }),
      }),
    );
    expect(limitRes.status).toBe(429);
  });

  it('POST /api/admin/auth/recovery clears login 429 lockout for rootadmin even when optional username is omitted', async () => {
    const actualService = await vi.importActual<typeof import('@/modules/admin-auth/service')>(
      '@/modules/admin-auth/service',
    );
    const { generateRecoveryCodes, hashSecret, normalizeSecurityAnswer } = await import(
      '@/modules/admin-auth/crypto'
    );

    const clientIp = '198.51.100.88';
    const limiter = actualService.getDefaultAdminRateLimiter();
    limiter.reset(`login:${clientIp}:rootadmin`);
    limiter.reset(`recovery:${clientIp}:rootadmin`);

    const passwordHash = await hashSecret('InitialRootPass!2026');
    const generated = await generateRecoveryCodes(2);
    const rootAccount = {
      id: 'root-1',
      username: 'rootadmin',
      passwordHash,
      isRoot: true,
      isActive: true,
      totpSecretEncrypted: null,
      totpEnabled: false,
      securityQuestions: [
        { question: 'Q1', answerHash: await hashSecret(normalizeSecurityAnswer('ans1')) },
        { question: 'Q2', answerHash: await hashSecret(normalizeSecurityAnswer('ans2')) },
        { question: 'Q3', answerHash: await hashSecret(normalizeSecurityAnswer('ans3')) },
      ],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const recoveryCodes = generated.hashes.map((codeHash, i) => ({
      id: `rc-${i}`,
      adminId: 'root-1',
      codeHash,
      usedAt: null as string | null,
      createdAt: '2026-01-01T00:00:00.000Z',
    }));

    const inMemoryRepo = {
      findByUsername: vi.fn(async (username: string) =>
        username === rootAccount.username ? rootAccount : null,
      ),
      findById: vi.fn(async (id: string) => (id === rootAccount.id ? rootAccount : null)),
      findRootAdmin: vi.fn(async () => rootAccount),
      listAdmins: vi.fn(async () => [rootAccount]),
      createAdmin: vi.fn(),
      updateAdmin: vi.fn(async (_id: string, patch: Record<string, unknown>) => {
        Object.assign(rootAccount, patch);
        return rootAccount;
      }),
      deleteAdmin: vi.fn(),
      listUnusedRecoveryCodes: vi.fn(async () =>
        recoveryCodes.filter((c) => c.usedAt === null),
      ),
      markRecoveryCodeUsed: vi.fn(async (codeId: string, usedAt: string) => {
        const match = recoveryCodes.find((c) => c.id === codeId && c.usedAt === null);
        if (!match) return false;
        match.usedAt = usedAt;
        return true;
      }),
      replaceRecoveryCodes: vi.fn(),
    };

    mockCreateSupabaseAdminAccountRepo.mockReturnValue(inMemoryRepo as never);
    mockCreateAdminAuthService.mockImplementation(
      ((repo: Parameters<typeof actualService.createAdminAuthService>[0]) =>
        actualService.createAdminAuthService(repo)) as unknown as () => typeof mockAdminAuthService,
    );
    mockCreateAdminSessionToken.mockResolvedValue('recovered-jwt');

    try {
      for (let i = 0; i < 5; i += 1) {
        const failRes = await loginAdmin(
          new Request('https://uet-ai.vn/api/admin/auth/login', {
            method: 'POST',
            headers: { 'x-forwarded-for': clientIp },
            body: JSON.stringify({ username: 'rootadmin', password: 'WrongPassword' }),
          }),
        );
        expect(failRes.status).toBe(401);
      }

      const lockedRes = await loginAdmin(
        new Request('https://uet-ai.vn/api/admin/auth/login', {
          method: 'POST',
          headers: { 'x-forwarded-for': clientIp },
          body: JSON.stringify({ username: 'rootadmin', password: 'InitialRootPass!2026' }),
        }),
      );
      expect(lockedRes.status).toBe(429);

      // Recover with username omitted
      const recoverRes = await recoverAdmin(
        new Request('https://uet-ai.vn/api/admin/auth/recovery', {
          method: 'POST',
          headers: { 'x-forwarded-for': clientIp },
          body: JSON.stringify({
            securityAnswers: ['ans1', 'ans2', 'ans3'],
            recoveryCode: generated.plainCodes[0],
            newPassword: 'HandoverNewPass!2027',
          }),
        }),
      );
      expect(recoverRes.status).toBe(200);

      // Immediate login as rootadmin succeeds without 429
      const loginAfterRecover = await loginAdmin(
        new Request('https://uet-ai.vn/api/admin/auth/login', {
          method: 'POST',
          headers: { 'x-forwarded-for': clientIp },
          body: JSON.stringify({ username: 'rootadmin', password: 'HandoverNewPass!2027' }),
        }),
      );
      expect(loginAfterRecover.status).toBe(200);
    } finally {
      limiter.reset(`login:${clientIp}:rootadmin`);
      limiter.reset(`recovery:${clientIp}:rootadmin`);
      mockCreateSupabaseAdminAccountRepo.mockImplementation(() => mockAdminAccountRepo);
      mockCreateAdminAuthService.mockImplementation(() => mockAdminAuthService);
    }
  });

  it('POST /api/admin/auth/logout clears admin cookie and POST /api/admin/auth/security enforces admin/root guards', async () => {
    const logoutRes = await logoutAdmin();
    expect(logoutRes.status).toBe(200);
    expect(mockClearAdminSessionCookie).toHaveBeenCalledTimes(1);

    // Unauthenticated -> 401
    mockRequireAdmin.mockRejectedValueOnce(
      new AuthError('Yêu cầu đăng nhập quản trị', 401, 'ADMIN_UNAUTHENTICATED'),
    );
    mockGetCoreMemberSession.mockResolvedValueOnce(null);

    const unauthSec = await securityAdmin(
      new Request('https://uet-ai.vn/api/admin/auth/security', {
        method: 'POST',
        body: JSON.stringify({ action: 'generate_totp_setup' }),
      }),
    );
    expect(unauthSec.status).toBe(401);

    // Sub-admin trying update_root_recovery -> 403 from AdminAuthService
    const subAdmin = { adminId: 'sub-1', username: 'sub1', isRoot: false };
    mockRequireAdmin.mockResolvedValueOnce(subAdmin);
    mockAdminAuthService.updateRootRecoveryConfig.mockRejectedValueOnce(
      new AdminAuthError('Root admin privileges are required', 403, 'FORBIDDEN_ROOT_ONLY'),
    );

    const subSec = await securityAdmin(
      new Request('https://uet-ai.vn/api/admin/auth/security', {
        method: 'POST',
        body: JSON.stringify({
          action: 'update_root_recovery',
          securityQuestions: [
            { question: 'Q1', answer: 'A1' },
            { question: 'Q2', answer: 'A2' },
            { question: 'Q3', answer: 'A3' },
          ],
          regenerateRecoveryCodes: true,
        }),
      }),
    );
    expect(subSec.status).toBe(403);

    // Root admin generating TOTP setup -> 200 with secret & otpauthUrl
    const rootAdmin = { adminId: 'root-1', username: 'rootadmin', isRoot: true };
    mockRequireAdmin.mockResolvedValueOnce(rootAdmin);
    const totpSetupRes = await securityAdmin(
      new Request('https://uet-ai.vn/api/admin/auth/security', {
        method: 'POST',
        body: JSON.stringify({ action: 'generate_totp_setup' }),
      }),
    );
    expect(totpSetupRes.status).toBe(200);
    const totpPayload = await totpSetupRes.json();
    expect(totpPayload.ok).toBe(true);
    expect(typeof totpPayload.secret).toBe('string');
    expect(totpPayload.otpauthUrl).toContain('otpauth://totp/');
  });
});

describe('requireAdminApiSession active-account enforcement & updateAdminMember persistence', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requireAdminApiSession rejects deleted or deactivated Sub-admin JWTs with 401 INACTIVE_ADMIN', async () => {
    // 1. Deleted Sub-admin
    mockRequireAdmin.mockResolvedValueOnce({
      adminId: 'sub-deleted',
      username: 'deletedsub',
      isRoot: false,
    });
    mockAdminAccountRepo.findById.mockResolvedValueOnce(null);

    await expect(requireAdminApiSession()).rejects.toMatchObject({
      status: 401,
      code: 'INACTIVE_ADMIN',
    });

    // 2. Deactivated Sub-admin (also verified via GET /api/admin/members)
    mockRequireAdmin.mockResolvedValueOnce({
      adminId: 'sub-inactive',
      username: 'inactivesub',
      isRoot: false,
    });
    mockAdminAccountRepo.findById.mockResolvedValueOnce({
      id: 'sub-inactive',
      username: 'inactivesub',
      passwordHash: 'hash',
      isRoot: false,
      isActive: false,
      totpSecretEncrypted: null,
      totpEnabled: false,
      securityQuestions: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    const res = await getMembers();
    expect(res.status).toBe(401);
  });

  it('updateAdminMember sets override flags only for changed role/status, preserves them for positionLabel/isBcn, and resets on resetOverrides', async () => {
    const actualGate = await vi.importActual<typeof import('@/modules/admin-portal/gate')>(
      '@/modules/admin-portal/gate',
    );

    const capturedPatches: Array<Record<string, unknown>> = [];

    mockSupabaseAdmin.from.mockImplementation((table: string) => {
      expect(table).toBe('members');
      return {
        update: vi.fn((patch: Record<string, unknown>) => {
          capturedPatches.push(patch);
          return {
            eq: vi.fn((_col: string, id: string) => ({
              select: vi.fn(() => ({
                maybeSingle: vi.fn(async () => ({
                  data: {
                    id,
                    auth_user_id: null,
                    email: 'member@vnu.edu.vn',
                    full_name: 'Nguyen Van A',
                    role: (patch.role as string | undefined) ?? 'member',
                    role_override: (patch.role_override as boolean | undefined) ?? false,
                    status: (patch.status as string | undefined) ?? 'active',
                    status_override: (patch.status_override as boolean | undefined) ?? false,
                    is_bcn: (patch.is_bcn as boolean | undefined) ?? false,
                    position_label:
                      'position_label' in patch
                        ? (patch.position_label as string | null)
                        : null,
                    department: null,
                    generation: null,
                    last_synced_at: null,
                    created_at: '2026-01-01T00:00:00.000Z',
                    updated_at: '2026-03-01T00:00:00.000Z',
                  },
                  error: null,
                })),
              })),
            })),
          };
        }),
      };
    });

    // 1. Updating only positionLabel and isBcn sets position_override = true without setting role_override or status_override
    await actualGate.updateAdminMember('m-1', {
      positionLabel: 'Trưởng ban Kỹ thuật',
      isBcn: true,
    });
    expect(capturedPatches[0]).toEqual({
      position_label: 'Trưởng ban Kỹ thuật',
      is_bcn: true,
      position_override: true,
    });
    expect(capturedPatches[0]).not.toHaveProperty('role_override');
    expect(capturedPatches[0]).not.toHaveProperty('status_override');

    // 2. Updating role sets role_override = true without touching status_override
    await actualGate.updateAdminMember('m-1', { role: 'editor' });
    expect(capturedPatches[1]).toEqual({
      role: 'editor',
      role_override: true,
    });
    expect(capturedPatches[1]).not.toHaveProperty('status_override');

    // 3. Updating status sets status_override = true without touching role_override
    await actualGate.updateAdminMember('m-1', { status: 'alumni' });
    expect(capturedPatches[2]).toEqual({
      status: 'alumni',
      status_override: true,
    });
    expect(capturedPatches[2]).not.toHaveProperty('role_override');

    // 4. resetOverrides clears role_override, status_override, and position_override
    await actualGate.updateAdminMember('m-1', { resetOverrides: true });
    expect(capturedPatches[3]).toEqual({
      role_override: false,
      status_override: false,
      position_override: false,
    });
  });

  it('blocks Sub-admins from bypassing Editor revocation via roleOverride: false or non-active status', async () => {
    mockRequireAdmin.mockResolvedValue({
      adminId: 'sub-1',
      username: 'subadmin',
      isRoot: false,
    });
    mockAdminAccountRepo.findById.mockResolvedValue({
      id: 'sub-1',
      username: 'subadmin',
      passwordHash: 'hash',
      isRoot: false,
      isActive: true,
      totpSecretEncrypted: null,
      totpEnabled: false,
      securityQuestions: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    mockFindAdminMemberById.mockResolvedValue({
      id: 'm-editor',
      role: 'editor',
      status: 'active',
    });

    for (const payload of [
      { roleOverride: false },
      { status: 'locked' },
      { status: 'alumni' },
    ]) {
      const res = await patchMember(
        new Request('https://uet-ai.vn/api/admin/members/m-editor', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }),
        { params: Promise.resolve({ id: 'm-editor' }) },
      );
      expect(res.status).toBe(403);
      expect(await res.json()).toMatchObject({ code: 'ROOT_ADMIN_REQUIRED' });
    }
  });
});
