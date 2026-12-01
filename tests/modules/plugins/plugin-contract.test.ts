import { describe, expect, it } from 'vitest';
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
