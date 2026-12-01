import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockSupabaseServer, mockSupabaseAdmin, mockGetCoreAdminSession } = vi.hoisted(() => ({
  mockSupabaseServer: {
    auth: {
      exchangeCodeForSession: vi.fn(),
      getUser: vi.fn(),
      signOut: vi.fn(),
    },
  },
  mockSupabaseAdmin: {
    from: vi.fn(),
  },
  mockGetCoreAdminSession: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: vi.fn(async () => mockSupabaseServer),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createSupabaseAdminClient: vi.fn(() => mockSupabaseAdmin),
}));

vi.mock('@/modules/admin-auth/session', () => ({
  getCoreAdminSession: mockGetCoreAdminSession,
}));

import { POST as logoutPost } from '@/app/api/auth/logout/route';
import { GET as callbackGet } from '@/app/auth/callback/route';
import {
  AuthError,
  assertActiveMember,
  assertAdmin,
  assertEditorOrAdmin,
  assertInternalViewer,
  assertRootAdmin,
  requireEditorOrAdmin,
} from '@/modules/auth/guards';
import {
  getCoreMemberSession,
  resolveWhitelistedMember,
  type MemberLookupRepo,
  type MemberWhitelistRecord,
} from '@/modules/auth/member-session';
import { sanitizeNextPath } from '@/modules/auth/redirect';
import {
  WHITELIST_REJECT_MESSAGE,
  type CoreAdminSession,
  type CoreMemberSession,
} from '@/modules/auth/types';

function makeMemberRecord(overrides: Partial<MemberWhitelistRecord> = {}): MemberWhitelistRecord {
  return {
    id: 'member-1',
    authUserId: 'auth-user-1',
    email: 'student@vnu.edu.vn',
    fullName: 'Nguyen Van A',
    role: 'member',
    status: 'active',
    isBcn: false,
    positionLabel: null,
    ...overrides,
  };
}

function makeMemberSession(overrides: Partial<CoreMemberSession> = {}): CoreMemberSession {
  return {
    userId: 'member-1',
    email: 'student@vnu.edu.vn',
    fullName: 'Nguyen Van A',
    role: 'member',
    status: 'active',
    isBcn: false,
    positionLabel: null,
    ...overrides,
  };
}

function makeAdminSession(overrides: Partial<CoreAdminSession> = {}): CoreAdminSession {
  return {
    adminId: 'admin-1',
    username: 'rootadmin',
    isRoot: true,
    ...overrides,
  };
}

describe('sanitizeNextPath', () => {
  it('accepts safe relative paths with subpaths, queries, and hashes', () => {
    expect(sanitizeNextPath('/su-kien')).toBe('/su-kien');
    expect(sanitizeNextPath('/dang-ky/seminar-ai')).toBe('/dang-ky/seminar-ai');
    expect(sanitizeNextPath('/quan-tri/su-kien?tab=internal')).toBe(
      '/quan-tri/su-kien?tab=internal',
    );
    expect(sanitizeNextPath('/')).toBe('/');
    expect(sanitizeNextPath('/su-kien#timeline')).toBe('/su-kien#timeline');
  });

  it('rejects protocol-relative, external URLs, backslashes, scripts, and blank values', () => {
    expect(sanitizeNextPath('//evil.com')).toBe('/');
    expect(sanitizeNextPath('///evil.com')).toBe('/');
    expect(sanitizeNextPath('https://evil.com')).toBe('/');
    expect(sanitizeNextPath('http://evil.com/path')).toBe('/');
    expect(sanitizeNextPath('/\\evil.com')).toBe('/');
    expect(sanitizeNextPath('\\\\evil.com')).toBe('/');
    expect(sanitizeNextPath('/%2f/evil.com')).toBe('/');
    expect(sanitizeNextPath('/%5cevil.com')).toBe('/');
    expect(sanitizeNextPath('javascript:alert(1)')).toBe('/');
    expect(sanitizeNextPath('')).toBe('/');
    expect(sanitizeNextPath('   ')).toBe('/');
    expect(sanitizeNextPath(null)).toBe('/');
    expect(sanitizeNextPath(undefined)).toBe('/');
    expect(sanitizeNextPath('/su-kien\r\n')).toBe('/');
  });
});

describe('resolveWhitelistedMember', () => {
  it('normalizes email and returns CoreMemberSession for active and alumni members', async () => {
    const activeRecord = makeMemberRecord({
      id: 'm-active',
      authUserId: null,
      email: 'student@vnu.edu.vn',
      role: 'editor',
      status: 'active',
      isBcn: true,
      positionLabel: 'Trưởng ban Học thuật',
    });
    const findByEmail = vi.fn().mockResolvedValue(activeRecord);
    const linkAuthUserId = vi.fn().mockResolvedValue(undefined);
    const repo: MemberLookupRepo = { findByEmail, linkAuthUserId };

    const activeResult = await resolveWhitelistedMember(
      '  Student@VNU.EDU.VN  ',
      repo,
      'supabase-uid-123',
    );

    expect(findByEmail).toHaveBeenCalledWith('student@vnu.edu.vn');
    expect(linkAuthUserId).toHaveBeenCalledWith('m-active', 'supabase-uid-123');
    expect(activeResult).toEqual({
      ok: true,
      member: {
        userId: 'm-active',
        email: 'student@vnu.edu.vn',
        fullName: 'Nguyen Van A',
        role: 'editor',
        status: 'active',
        isBcn: true,
        positionLabel: 'Trưởng ban Học thuật',
      },
    });

    const alumniRecord = makeMemberRecord({
      id: 'm-alumni',
      authUserId: 'existing-uid',
      email: 'alumni@vnu.edu.vn',
      role: 'member',
      status: 'alumni',
    });
    const alumniFind = vi.fn().mockResolvedValue(alumniRecord);
    const alumniLink = vi.fn().mockResolvedValue(undefined);

    const alumniResult = await resolveWhitelistedMember(
      'alumni@vnu.edu.vn',
      { findByEmail: alumniFind, linkAuthUserId: alumniLink },
      'other-uid',
    );

    expect(alumniLink).not.toHaveBeenCalled();
    expect(alumniResult).toEqual({
      ok: true,
      member: {
        userId: 'm-alumni',
        email: 'alumni@vnu.edu.vn',
        fullName: 'Nguyen Van A',
        role: 'member',
        status: 'alumni',
        isBcn: false,
        positionLabel: null,
      },
    });
  });

  it('rejects non-whitelisted emails with exact Vietnamese message', async () => {
    const repo: MemberLookupRepo = {
      findByEmail: vi.fn().mockResolvedValue(null),
    };

    const result = await resolveWhitelistedMember('outsider@gmail.com', repo);
    expect(result).toEqual({
      ok: false,
      reason: 'not_whitelisted',
      message: WHITELIST_REJECT_MESSAGE,
    });
    expect(WHITELIST_REJECT_MESSAGE).toBe(
      'Email chưa nằm trong danh sách thành viên CLB, vui lòng liên hệ BCN',
    );
  });

  it('rejects locked members with reason locked and does not link auth user id', async () => {
    const linkAuthUserId = vi.fn();
    const repo: MemberLookupRepo = {
      findByEmail: vi
        .fn()
        .mockResolvedValue(makeMemberRecord({ authUserId: null, status: 'locked' })),
      linkAuthUserId,
    };

    const result = await resolveWhitelistedMember('student@vnu.edu.vn', repo, 'uid-1');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('locked');
    }
    expect(linkAuthUserId).not.toHaveBeenCalled();
  });
});

describe('RBAC guards', () => {
  it('assertInternalViewer allows active member, alumni member, active editor, and admin; rejects guest (401) and locked (403)', () => {
    const activeMember = makeMemberSession({ role: 'member', status: 'active' });
    const alumniMember = makeMemberSession({ role: 'member', status: 'alumni' });
    const activeEditor = makeMemberSession({ role: 'editor', status: 'active' });
    const lockedMember = makeMemberSession({ role: 'member', status: 'locked' });
    const admin = makeAdminSession({ isRoot: false });

    expect(assertInternalViewer({ member: activeMember, admin: null })).toEqual({
      kind: 'member',
      member: activeMember,
    });
    expect(assertInternalViewer({ member: alumniMember, admin: null })).toEqual({
      kind: 'member',
      member: alumniMember,
    });
    expect(assertInternalViewer({ member: activeEditor, admin: null })).toEqual({
      kind: 'member',
      member: activeEditor,
    });
    expect(assertInternalViewer({ member: null, admin })).toEqual({
      kind: 'admin',
      admin,
    });

    expect(() => assertInternalViewer({ member: null, admin: null })).toThrowError(AuthError);
    try {
      assertInternalViewer(null);
    } catch (err) {
      expect(err).toBeInstanceOf(AuthError);
      expect((err as AuthError).status).toBe(401);
    }

    try {
      assertInternalViewer({ member: lockedMember, admin: null });
      expect.unreachable('should throw');
    } catch (err) {
      expect(err).toBeInstanceOf(AuthError);
      expect((err as AuthError).status).toBe(403);
    }
  });

  it('assertActiveMember allows active member and active editor; rejects alumni (403), locked (403), and guest (401)', () => {
    const activeMember = makeMemberSession({ role: 'member', status: 'active' });
    const activeEditor = makeMemberSession({ role: 'editor', status: 'active' });
    const alumniMember = makeMemberSession({ role: 'member', status: 'alumni' });
    const lockedMember = makeMemberSession({ role: 'member', status: 'locked' });

    expect(assertActiveMember(activeMember)).toEqual(activeMember);
    expect(assertActiveMember(activeEditor)).toEqual(activeEditor);

    try {
      assertActiveMember(null);
      expect.unreachable('should throw');
    } catch (err) {
      expect(err).toBeInstanceOf(AuthError);
      expect((err as AuthError).status).toBe(401);
    }

    for (const denied of [alumniMember, lockedMember]) {
      try {
        assertActiveMember(denied);
        expect.unreachable('should throw');
      } catch (err) {
        expect(err).toBeInstanceOf(AuthError);
        expect((err as AuthError).status).toBe(403);
      }
    }
  });

  it('assertEditorOrAdmin allows active editor and admin; rejects downgraded editor (alumni/locked), regular member, and guest', () => {
    const activeEditor = makeMemberSession({ role: 'editor', status: 'active' });
    const alumniEditor = makeMemberSession({ role: 'editor', status: 'alumni' });
    const lockedEditor = makeMemberSession({ role: 'editor', status: 'locked' });
    const activeMember = makeMemberSession({ role: 'member', status: 'active' });
    const admin = makeAdminSession({ isRoot: false });

    expect(assertEditorOrAdmin({ member: activeEditor, admin: null })).toEqual({
      kind: 'member',
      member: activeEditor,
    });
    expect(assertEditorOrAdmin({ member: null, admin })).toEqual({
      kind: 'admin',
      admin,
    });

    try {
      assertEditorOrAdmin({ member: null, admin: null });
      expect.unreachable('should throw');
    } catch (err) {
      expect(err).toBeInstanceOf(AuthError);
      expect((err as AuthError).status).toBe(401);
    }

    for (const denied of [alumniEditor, lockedEditor, activeMember]) {
      try {
        assertEditorOrAdmin({ member: denied, admin: null });
        expect.unreachable('should throw');
      } catch (err) {
        expect(err).toBeInstanceOf(AuthError);
        expect((err as AuthError).status).toBe(403);
      }
    }
  });

  it('assertAdmin and assertRootAdmin enforce admin authentication and root flag', () => {
    const rootAdmin = makeAdminSession({ isRoot: true });
    const regularAdmin = makeAdminSession({ isRoot: false });

    expect(assertAdmin(rootAdmin)).toEqual(rootAdmin);
    expect(assertAdmin(regularAdmin)).toEqual(regularAdmin);
    expect(assertRootAdmin(rootAdmin)).toEqual(rootAdmin);

    try {
      assertAdmin(null);
      expect.unreachable('should throw');
    } catch (err) {
      expect(err).toBeInstanceOf(AuthError);
      expect((err as AuthError).status).toBe(401);
    }

    try {
      assertRootAdmin(null);
      expect.unreachable('should throw');
    } catch (err) {
      expect(err).toBeInstanceOf(AuthError);
      expect((err as AuthError).status).toBe(401);
    }

    try {
      assertRootAdmin(regularAdmin);
      expect.unreachable('should throw');
    } catch (err) {
      expect(err).toBeInstanceOf(AuthError);
      expect((err as AuthError).status).toBe(403);
    }
  });
});

function createAdminMembersTableMock(options: {
  byEmail?: Record<string, unknown> | null;
  byAuthUserId?: Record<string, unknown> | null;
}) {
  const updateIs = vi.fn().mockResolvedValue({ error: null });
  const updateEq = vi.fn(() => ({ is: updateIs }));
  const update = vi.fn(() => ({ eq: updateEq }));

  const select = vi.fn(() => ({
    eq: vi.fn((col: string) => ({
      maybeSingle: vi.fn(async () => ({
        data: col === 'email' ? (options.byEmail ?? null) : (options.byAuthUserId ?? null),
        error: null,
      })),
    })),
  }));

  mockSupabaseAdmin.from.mockImplementation(() => ({
    select,
    update,
  }));

  return { update, updateEq, updateIs };
}

describe('OAuth callback, live member session, and logout route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCoreAdminSession.mockResolvedValue(null);
    mockSupabaseServer.auth.signOut.mockResolvedValue({ error: null });
  });

  it('rejects downgraded editor on live DB check via getCoreMemberSession + requireEditorOrAdmin', async () => {
    mockSupabaseServer.auth.getUser.mockResolvedValue({
      data: { user: { id: 'auth-1', email: 'editor@vnu.edu.vn' } },
      error: null,
    });

    createAdminMembersTableMock({
      byAuthUserId: {
        id: 'member-editor-1',
        auth_user_id: 'auth-1',
        email: 'editor@vnu.edu.vn',
        full_name: 'Downgraded Editor',
        role: 'editor',
        status: 'alumni',
        is_bcn: false,
        position_label: null,
      },
    });

    const session = await getCoreMemberSession();
    expect(session?.status).toBe('alumni');

    await expect(requireEditorOrAdmin()).rejects.toMatchObject({
      status: 403,
      code: 'MEMBER_NOT_ACTIVE',
    });
  });

  it('OAuth callback signs out and redirects non-whitelisted or locked users, and links/redirects whitelisted users safely', async () => {
    // 1. Non-whitelisted
    mockSupabaseServer.auth.exchangeCodeForSession.mockResolvedValueOnce({
      data: {
        user: {
          id: 'auth-outsider',
          email: 'outsider@gmail.com',
          email_confirmed_at: '2026-01-01T00:00:00Z',
        },
      },
      error: null,
    });
    createAdminMembersTableMock({ byEmail: null });

    const nonWhitelistRes = await callbackGet(
      new Request('https://uet-ai.vn/auth/callback?code=abc&next=/su-kien'),
    );
    expect(mockSupabaseServer.auth.signOut).toHaveBeenCalledTimes(1);
    expect(nonWhitelistRes.headers.get('location')).toBe(
      'https://uet-ai.vn/dang-nhap?error=not_whitelisted',
    );

    // 2. Locked member
    mockSupabaseServer.auth.exchangeCodeForSession.mockResolvedValueOnce({
      data: {
        user: {
          id: 'auth-locked',
          email: 'locked@vnu.edu.vn',
          email_confirmed_at: '2026-01-01T00:00:00Z',
        },
      },
      error: null,
    });
    createAdminMembersTableMock({
      byEmail: {
        id: 'member-locked',
        auth_user_id: null,
        email: 'locked@vnu.edu.vn',
        full_name: 'Locked User',
        role: 'member',
        status: 'locked',
        is_bcn: false,
        position_label: null,
      },
    });

    const lockedRes = await callbackGet(
      new Request('https://uet-ai.vn/auth/callback?code=abc&next=/su-kien'),
    );
    expect(mockSupabaseServer.auth.signOut).toHaveBeenCalledTimes(2);
    expect(lockedRes.headers.get('location')).toBe(
      'https://uet-ai.vn/dang-nhap?error=locked',
    );

    // 3. Whitelisted active member with open-redirect attempt in ?next=
    mockSupabaseServer.auth.exchangeCodeForSession.mockResolvedValueOnce({
      data: {
        user: {
          id: 'auth-valid',
          email: 'Member@VNU.EDU.VN',
          email_confirmed_at: '2026-01-01T00:00:00Z',
        },
      },
      error: null,
    });
    const { update } = createAdminMembersTableMock({
      byEmail: {
        id: 'member-valid',
        auth_user_id: null,
        email: 'member@vnu.edu.vn',
        full_name: 'Valid Member',
        role: 'member',
        status: 'active',
        is_bcn: false,
        position_label: null,
      },
    });

    const okRes = await callbackGet(
      new Request('https://uet-ai.vn/auth/callback?code=abc&next=//evil.com'),
    );
    expect(update).toHaveBeenCalledWith({ auth_user_id: 'auth-valid' });
    expect(okRes.headers.get('location')).toBe('https://uet-ai.vn/');
  });

  it('OAuth callback signs out and redirects to oauth_failed if whitelist lookup or linking throws after code exchange', async () => {
    mockSupabaseServer.auth.exchangeCodeForSession.mockResolvedValueOnce({
      data: {
        user: {
          id: 'auth-db-err',
          email: 'member@vnu.edu.vn',
          email_confirmed_at: '2026-01-01T00:00:00Z',
        },
      },
      error: null,
    });

    mockSupabaseAdmin.from.mockImplementationOnce(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn().mockResolvedValue({
            data: null,
            error: { message: 'connection refused' },
          }),
        })),
      })),
    }));

    const res = await callbackGet(
      new Request('https://uet-ai.vn/auth/callback?code=abc&next=/su-kien'),
    );

    expect(mockSupabaseServer.auth.signOut).toHaveBeenCalledTimes(1);
    expect(res.headers.get('location')).toBe('https://uet-ai.vn/dang-nhap?error=oauth_failed');
  });

  it('POST /api/auth/logout signs out Supabase session and returns { ok: true }', async () => {
    const res = await logoutPost();
    expect(mockSupabaseServer.auth.signOut).toHaveBeenCalledTimes(1);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });
});

