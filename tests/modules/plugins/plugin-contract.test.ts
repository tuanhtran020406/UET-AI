import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  mockCookiesGet,
  mockSupabaseAdmin,
  mockGetCoreMemberSession,
  mockRedirect,
  mockGetClubSettings,
} = vi.hoisted(() => ({
  mockCookiesGet: vi.fn(),
  mockSupabaseAdmin: { from: vi.fn() },
  mockGetCoreMemberSession: vi.fn(),
  mockRedirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  mockGetClubSettings: vi.fn(),
}));

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({
    get: mockCookiesGet,
  })),
}));

vi.mock('next/navigation', () => ({
  redirect: mockRedirect,
}));

vi.mock('@/lib/supabase/admin', () => ({
  createSupabaseAdminClient: vi.fn(() => mockSupabaseAdmin),
}));

vi.mock('@/modules/auth/member-session', () => ({
  getCoreMemberSession: mockGetCoreMemberSession,
}));

vi.mock('@/modules/club/repository', () => ({
  getClubSettings: mockGetClubSettings,
}));

import EventPluginLayout from '@/app/events/[slug]/layout';
import { createAdminSessionToken } from '@/modules/admin-auth/session';
import {
  canJoinInternalEvent,
  canScoreAsBcn,
  getCoreAdminSession,
  getCoreMemberSession,
  type CoreAdminSession,
  type CoreMemberSession,
} from '@/modules/plugins';

function makeMemberSession(
  overrides: Partial<CoreMemberSession> = {},
): CoreMemberSession {
  return {
    userId: 'member-1',
    email: 'member@vnu.edu.vn',
    fullName: 'Nguyen Van A',
    role: 'member',
    status: 'active',
    isBcn: false,
    positionLabel: null,
    ...overrides,
  };
}

describe('Plugin SDK contract (Milestone 2 readiness)', () => {
  it('exports session resolvers and type shapes expected by event plugins', () => {
    expect(typeof getCoreMemberSession).toBe('function');
    expect(typeof getCoreAdminSession).toBe('function');

    const memberSession: CoreMemberSession = makeMemberSession({
      role: 'editor',
      status: 'active',
      isBcn: true,
      positionLabel: 'Trưởng ban Chuyên môn',
    });

    const adminSession: CoreAdminSession = {
      adminId: 'admin-1',
      username: 'rootadmin',
      isRoot: true,
    };

    expect(memberSession).toEqual({
      userId: 'member-1',
      email: 'member@vnu.edu.vn',
      fullName: 'Nguyen Van A',
      role: 'editor',
      status: 'active',
      isBcn: true,
      positionLabel: 'Trưởng ban Chuyên môn',
    });
    expect(Object.keys(memberSession).sort()).toEqual([
      'email',
      'fullName',
      'isBcn',
      'positionLabel',
      'role',
      'status',
      'userId',
    ]);
    expect(adminSession.isRoot).toBe(true);
  });

  it('allows only active members/editors to join internal events', () => {
    expect(canJoinInternalEvent(makeMemberSession({ role: 'member', status: 'active' }))).toBe(
      true,
    );
    expect(canJoinInternalEvent(makeMemberSession({ role: 'editor', status: 'active' }))).toBe(
      true,
    );

    expect(canJoinInternalEvent(null)).toBe(false);
    expect(canJoinInternalEvent(makeMemberSession({ status: 'alumni' }))).toBe(false);
    expect(canJoinInternalEvent(makeMemberSession({ status: 'locked' }))).toBe(false);
  });

  it('allows BCN scoring only when member is active and isBcn is true', () => {
    expect(
      canScoreAsBcn(makeMemberSession({ role: 'member', status: 'active', isBcn: true })),
    ).toBe(true);
    expect(
      canScoreAsBcn(makeMemberSession({ role: 'editor', status: 'active', isBcn: true })),
    ).toBe(true);

    expect(canScoreAsBcn(null)).toBe(false);
    expect(
      canScoreAsBcn(makeMemberSession({ role: 'editor', status: 'active', isBcn: false })),
    ).toBe(false);
    expect(
      canScoreAsBcn(makeMemberSession({ role: 'member', status: 'alumni', isBcn: true })),
    ).toBe(false);
    expect(
      canScoreAsBcn(makeMemberSession({ role: 'member', status: 'locked', isBcn: true })),
    ).toBe(false);
  });
});

describe('Plugin SDK & /events/[slug] layout revoked Sub-admin enforcement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_APP_URL = 'https://uet-ai.vn';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://demo.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
    process.env.ADMIN_GATE_PATH = '/system-gate-admin';
    process.env.ADMIN_SESSION_SECRET = 'session-secret-at-least-32-chars-long-123';
    process.env.ADMIN_TOTP_ENCRYPTION_KEY = 'totp-encryption-key-at-least-32-chars-456';
    process.env.CRON_SECRET = 'cron-secret-at-least-16';
  });

  function mockAdminAccountRow(row: Record<string, unknown> | null) {
    mockSupabaseAdmin.from.mockImplementation((table: string) => {
      if (table !== 'admin_accounts') {
        throw new Error(`Unexpected table ${table}`);
      }
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(async () => ({
              data: row,
              error: null,
            })),
          })),
        })),
      };
    });
  }

  it('rejects deactivated or deleted Sub-admin JWTs in plugins getCoreAdminSession and redirects on /events/[slug]', async () => {
    const token = await createAdminSessionToken({
      adminId: 'sub-inactive',
      username: 'subinactive',
      isRoot: false,
    });
    mockCookiesGet.mockReturnValue({ value: token });
    mockGetCoreMemberSession.mockResolvedValue(null);

    // 1. Deactivated Sub-admin -> getCoreAdminSession() returns null & EventPluginLayout redirects to login
    mockAdminAccountRow({
      id: 'sub-inactive',
      username: 'subinactive',
      is_root: false,
      is_active: false,
    });

    expect(await getCoreAdminSession()).toBeNull();
    await expect(
      EventPluginLayout({
        children: null,
        params: Promise.resolve({ slug: 'logo-contest' }),
      }),
    ).rejects.toThrow('NEXT_REDIRECT:/dang-nhap?next=%2Fevents%2Flogo-contest');

    // 2. Deleted Sub-admin -> getCoreAdminSession() returns null & EventPluginLayout redirects to login
    mockAdminAccountRow(null);
    expect(await getCoreAdminSession()).toBeNull();
    await expect(
      EventPluginLayout({
        children: null,
        params: Promise.resolve({ slug: 'logo-contest' }),
      }),
    ).rejects.toThrow('NEXT_REDIRECT:/dang-nhap?next=%2Fevents%2Flogo-contest');
  });
});
