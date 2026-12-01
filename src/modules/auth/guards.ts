import { createSupabaseAdminAccountRepo } from '@/modules/admin-auth/service';
import { getCoreAdminSession } from '@/modules/admin-auth/session';
import { getCoreMemberSession } from '@/modules/auth/member-session';
import {
  ALUMNI_DISABLED_CTA_MESSAGE,
  type CoreAdminSession,
  type CoreMemberSession,
} from '@/modules/auth/types';

/**
 * Error thrown by RBAC guards with HTTP status metadata (`401` or `403`).
 */
export class AuthError extends Error {
  readonly status: 401 | 403;
  readonly code: string;

  constructor(message: string, status: 401 | 403, code: string) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
    this.code = code;
  }
}

export type ViewerContext = {
  member?: CoreMemberSession | null;
  admin?: CoreAdminSession | null;
};

export type InternalViewer =
  | { kind: 'admin'; admin: CoreAdminSession }
  | { kind: 'member'; member: CoreMemberSession };

/**
 * Allows any non-locked member (`active` or `alumni`, `member` or `editor`) or an admin.
 */
export function assertInternalViewer(viewer: ViewerContext | null | undefined): InternalViewer {
  if (viewer?.admin) {
    return { kind: 'admin', admin: viewer.admin };
  }

  const member = viewer?.member;
  if (!member) {
    throw new AuthError('Yêu cầu đăng nhập để xem nội dung nội bộ', 401, 'UNAUTHENTICATED');
  }

  if (member.status === 'locked') {
    throw new AuthError('Tài khoản thành viên đã bị khóa', 403, 'MEMBER_LOCKED');
  }

  return { kind: 'member', member };
}

/**
 * Allows only active members (`member` or `editor` with `status === 'active'`).
 */
export function assertActiveMember(
  member: CoreMemberSession | null | undefined,
): CoreMemberSession {
  if (!member) {
    throw new AuthError('Yêu cầu đăng nhập thành viên', 401, 'UNAUTHENTICATED');
  }

  if (member.status === 'locked') {
    throw new AuthError('Tài khoản thành viên đã bị khóa', 403, 'MEMBER_LOCKED');
  }

  if (member.status !== 'active') {
    throw new AuthError(ALUMNI_DISABLED_CTA_MESSAGE, 403, 'MEMBER_NOT_ACTIVE');
  }

  return member;
}

/**
 * Allows an active `editor` or an authenticated Hidden Admin Gate session.
 * Rejects `alumni` or `locked` editors with `403`.
 */
export function assertEditorOrAdmin(viewer: ViewerContext | null | undefined): InternalViewer {
  if (viewer?.admin) {
    return { kind: 'admin', admin: viewer.admin };
  }

  const member = viewer?.member;
  if (!member) {
    throw new AuthError('Yêu cầu đăng nhập để thực hiện thao tác quản trị', 401, 'UNAUTHENTICATED');
  }

  if (member.status === 'locked') {
    throw new AuthError('Tài khoản thành viên đã bị khóa', 403, 'MEMBER_LOCKED');
  }

  if (member.status !== 'active') {
    throw new AuthError(ALUMNI_DISABLED_CTA_MESSAGE, 403, 'MEMBER_NOT_ACTIVE');
  }

  if (member.role !== 'editor') {
    throw new AuthError('Bạn không có quyền biên tập nội dung', 403, 'EDITOR_REQUIRED');
  }

  return { kind: 'member', member };
}

/**
 * Allows any authenticated Hidden Admin Gate session.
 */
export function assertAdmin(admin: CoreAdminSession | null | undefined): CoreAdminSession {
  if (!admin) {
    throw new AuthError('Yêu cầu đăng nhập quản trị', 401, 'ADMIN_UNAUTHENTICATED');
  }

  return admin;
}

/**
 * Allows only the immutable Root Admin session (`isRoot === true`).
 */
export function assertRootAdmin(admin: CoreAdminSession | null | undefined): CoreAdminSession {
  const verifiedAdmin = assertAdmin(admin);
  if (!verifiedAdmin.isRoot) {
    throw new AuthError('Chỉ Root Admin mới có quyền thực hiện thao tác này', 403, 'ROOT_ADMIN_REQUIRED');
  }

  return verifiedAdmin;
}

async function resolveVerifiedAdminSession(): Promise<{
  admin: CoreAdminSession | null;
  revoked: boolean;
}> {
  const session = await getCoreAdminSession();
  if (!session) {
    return { admin: null, revoked: false };
  }

  const account = await createSupabaseAdminAccountRepo().findById(session.adminId);
  if (!account || !account.isActive) {
    return { admin: null, revoked: true };
  }

  return {
    admin: {
      adminId: account.id,
      username: account.username,
      isRoot: account.isRoot,
    },
    revoked: false,
  };
}

/**
 * Request-scoped guard allowing non-locked members (`active`/`alumni`) or active admins.
 */
export async function requireInternalViewer(): Promise<InternalViewer> {
  const { admin, revoked } = await resolveVerifiedAdminSession();
  if (admin) {
    return assertInternalViewer({ admin });
  }

  const member = await getCoreMemberSession();
  if (revoked && !member) {
    throw new AuthError(
      'Tài khoản quản trị không tồn tại hoặc đã bị vô hiệu hóa',
      401,
      'INACTIVE_ADMIN',
    );
  }

  return assertInternalViewer({ member, admin: null });
}

/**
 * Request-scoped guard allowing only `active` members.
 */
export async function requireActiveMember(): Promise<CoreMemberSession> {
  const member = await getCoreMemberSession();
  return assertActiveMember(member);
}

/**
 * Request-scoped guard allowing only `active` editors or active admins.
 */
export async function requireEditorOrAdmin(): Promise<InternalViewer> {
  const { admin, revoked } = await resolveVerifiedAdminSession();
  if (admin) {
    return assertEditorOrAdmin({ admin });
  }

  const member = await getCoreMemberSession();
  if (revoked && !member) {
    throw new AuthError(
      'Tài khoản quản trị không tồn tại hoặc đã bị vô hiệu hóa',
      401,
      'INACTIVE_ADMIN',
    );
  }

  return assertEditorOrAdmin({ member, admin: null });
}

/**
 * Request-scoped guard allowing any active authenticated Hidden Admin Gate session.
 */
export async function requireAdmin(): Promise<CoreAdminSession> {
  const { admin, revoked } = await resolveVerifiedAdminSession();
  if (revoked) {
    throw new AuthError(
      'Tài khoản quản trị không tồn tại hoặc đã bị vô hiệu hóa',
      401,
      'INACTIVE_ADMIN',
    );
  }

  return assertAdmin(admin);
}

/**
 * Request-scoped guard allowing only the active Root Admin session.
 */
export async function requireRootAdmin(): Promise<CoreAdminSession> {
  const { admin, revoked } = await resolveVerifiedAdminSession();
  if (revoked) {
    throw new AuthError(
      'Tài khoản quản trị không tồn tại hoặc đã bị vô hiệu hóa',
      401,
      'INACTIVE_ADMIN',
    );
  }

  return assertRootAdmin(admin);
}
