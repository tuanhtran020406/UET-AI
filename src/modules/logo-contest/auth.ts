import {
  canJoinInternalEvent,
  canScoreAsBcn,
  getCoreAdminSession,
  getCoreMemberSession,
  type CoreAdminSession,
  type CoreMemberSession,
} from '@/modules/plugins';
import { LogoContestError, type ContestPhase } from './types';

export type LogoContestViewer = {
  admin: CoreAdminSession | null;
  member: CoreMemberSession | null;
};

export type ContestOperator = {
  actorType: 'admin' | 'bcn';
  actorId: string;
  actorLabel: string;
  memberUserId: string | null;
};

/**
 * Resolves both Core Admin and Core Member sessions via the Core Plugin SDK.
 * `getCoreAdminSession()` already verifies live `admin_accounts.is_active` state in DB,
 * and errors degrade gracefully to `null`.
 */
export async function resolveLogoContestViewer(): Promise<LogoContestViewer> {
  const [admin, member] = await Promise.all([
    getCoreAdminSession().catch(() => null),
    getCoreMemberSession().catch(() => null),
  ]);

  return { admin, member };
}

/**
 * Enforces contest visibility rules by phase:
 * - Unauthenticated guests receive `401`.
 * - Locked members (without an active admin session) receive `403`.
 * - Alumni members (without an active admin session) receive `403` before `published`, and may view the `published` archive.
 * - Active members, active BCN, and active admins may view all phases.
 */
export function assertCanViewContest(viewer: LogoContestViewer, phase: ContestPhase): void {
  if (!viewer.admin && !viewer.member) {
    throw new LogoContestError(
      'Vui lòng đăng nhập để truy cập cuộc thi',
      401,
      'UNAUTHENTICATED',
    );
  }

  if (viewer.admin) {
    return;
  }

  const member = viewer.member;
  if (!member) {
    throw new LogoContestError(
      'Vui lòng đăng nhập để truy cập cuộc thi',
      401,
      'UNAUTHENTICATED',
    );
  }

  if (member.status === 'locked') {
    throw new LogoContestError(
      'Tài khoản thành viên đã bị khóa, vui lòng liên hệ BCN để được hỗ trợ',
      403,
      'MEMBER_LOCKED',
    );
  }

  if (member.status === 'alumni' && phase !== 'published') {
    throw new LogoContestError(
      'Hoạt động chỉ dành cho thành viên đang hoạt động',
      403,
      'ALUMNI_BLOCKED',
    );
  }

  if (member.status !== 'active' && member.status !== 'alumni') {
    throw new LogoContestError(
      'Tài khoản không có quyền truy cập cuộc thi',
      403,
      'FORBIDDEN',
    );
  }
}

/**
 * Enforces participant eligibility (submitting, supplementing, voting, or BCN scoring):
 * - Always runs against the `member` session (`status === 'active'`), even in dual-session browsers.
 * - Rejects unauthenticated (`401`), admin-only (`403`), `alumni` (`403`), and `locked` (`403`).
 */
export function assertCanParticipate(viewer: LogoContestViewer): CoreMemberSession {
  if (!viewer.admin && !viewer.member) {
    throw new LogoContestError(
      'Vui lòng đăng nhập thành viên để tham gia cuộc thi',
      401,
      'UNAUTHENTICATED',
    );
  }

  if (!viewer.member) {
    throw new LogoContestError(
      'Tài khoản quản trị kỹ thuật không tham gia nộp bài hoặc bình chọn',
      403,
      'ADMIN_PARTICIPATION_FORBIDDEN',
    );
  }

  if (viewer.member.status === 'locked') {
    throw new LogoContestError(
      'Tài khoản thành viên đã bị khóa',
      403,
      'MEMBER_LOCKED',
    );
  }

  if (!canJoinInternalEvent(viewer.member)) {
    throw new LogoContestError(
      'Hoạt động chỉ dành cho thành viên đang hoạt động',
      403,
      'MEMBER_NOT_ACTIVE',
    );
  }

  return viewer.member;
}

/**
 * Enforces contest operations eligibility (`admin` or active `isBcn` member).
 * Preserves `memberUserId` when a dual-session browser holds both `admin` and `member` cookies
 * so self-conflict checks cannot be bypassed.
 */
export function assertCanOperateContest(viewer: LogoContestViewer): ContestOperator {
  if (!viewer.admin && !viewer.member) {
    throw new LogoContestError(
      'Vui lòng đăng nhập để thực hiện thao tác điều hành',
      401,
      'UNAUTHENTICATED',
    );
  }

  if (viewer.admin) {
    return {
      actorType: 'admin',
      actorId: viewer.admin.adminId,
      actorLabel: `Admin (${viewer.admin.username})`,
      memberUserId: viewer.member?.userId ?? null,
    };
  }

  if (canScoreAsBcn(viewer.member) && viewer.member) {
    return {
      actorType: 'bcn',
      actorId: viewer.member.userId,
      actorLabel: viewer.member.positionLabel
        ? `BCN (${viewer.member.positionLabel})`
        : `BCN (${viewer.member.fullName})`,
      memberUserId: viewer.member.userId,
    };
  }

  if (viewer.member?.status === 'locked') {
    throw new LogoContestError(
      'Tài khoản thành viên đã bị khóa',
      403,
      'MEMBER_LOCKED',
    );
  }

  throw new LogoContestError(
    'Chỉ thành viên Ban Chủ nhiệm hoặc Quản trị viên mới có quyền điều hành cuộc thi',
    403,
    'BCN_OR_ADMIN_REQUIRED',
  );
}

/**
 * Prevents conflict-of-interest operations (self-screening, self-disqualification,
 * self-tiebreak resolution) whenever `viewer.member.userId` owns any target submission —
 * even if `viewer.admin !== null` in a dual-session browser.
 */
export function assertNoSelfConflict(
  viewer: LogoContestViewer,
  targetAuthorMemberIds: ReadonlyArray<string>,
  errorMessage = 'Không thể thực hiện thao tác điều hành trên bài dự thi của chính bạn',
): void {
  if (viewer.member && targetAuthorMemberIds.includes(viewer.member.userId)) {
    throw new LogoContestError(errorMessage, 403, 'SELF_CONFLICT_FORBIDDEN');
  }
}
