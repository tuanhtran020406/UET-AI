import { getCoreAdminSession } from '@/modules/admin-auth/session';
import { getCoreMemberSession } from '@/modules/auth/member-session';
import type { CoreAdminSession, CoreMemberSession } from '@/modules/auth/types';

export { getCoreMemberSession, getCoreAdminSession };
export type { CoreMemberSession, CoreAdminSession };

/**
 * Returns true only for authenticated, currently active club members (`member` or `editor`).
 * Rejects unauthenticated guests (`null`), `alumni`, and `locked` accounts.
 */
export function canJoinInternalEvent(member: CoreMemberSession | null): boolean {
  return member !== null && member.status === 'active';
}

/**
 * Returns true only when the viewer is an active member who belongs to Ban Chủ nhiệm (`isBcn === true`).
 * Used by Milestone 2 event plugins such as `/events/logo-contest`.
 */
export function canScoreAsBcn(member: CoreMemberSession | null): boolean {
  return member !== null && member.status === 'active' && member.isBcn === true;
}
