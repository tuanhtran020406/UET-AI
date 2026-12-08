import type { PublicAdminAccount } from '@/modules/admin-auth/service';
import type {
  AdminMemberRecord,
  WhitelistSyncLogRecord,
} from '@/modules/admin-portal/gate';
import type { CoreAdminSession, MemberRole, MemberStatus } from '@/modules/auth/types';

export type AdminDashboardClientProps = {
  gateSegment: string;
  admin: CoreAdminSession;
  initialTotpEnabled: boolean;
  initialHasRecoveryQuestions: boolean;
  initialMembers: AdminMemberRecord[];
  initialSyncLogs: WhitelistSyncLogRecord[];
  initialAdminAccounts: PublicAdminAccount[] | null;
};

export type DashboardTab = 'members' | 'security';

export type ProfileFilterKey = 'all' | 'pending_review' | 'completed' | 'pending';

export type AdminFeedbackState = {
  type: 'success' | 'error';
  message: string;
};

export type MemberRowDraft = {
  role: MemberRole;
  positionLabel: string;
  isBcn: boolean;
  status: MemberStatus;
};

export type MemberProfileDraft = {
  fullName: string;
  cohortClassMajor: string;
  school: string;
  department: string;
  bio: string;
};

export function buildMemberDraftsMap(
  members: AdminMemberRecord[],
): Record<string, MemberRowDraft> {
  const map: Record<string, MemberRowDraft> = {};
  for (const m of members) {
    map[m.id] = {
      role: m.role,
      positionLabel: m.positionLabel ?? '',
      isBcn: m.isBcn,
      status: m.status,
    };
  }
  return map;
}
