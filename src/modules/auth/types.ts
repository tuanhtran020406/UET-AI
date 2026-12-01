import type { CoreAdminSession } from '@/modules/admin-auth/session';

export type { CoreAdminSession };

export const WHITELIST_REJECT_MESSAGE =
  'Email chưa nằm trong danh sách thành viên CLB, vui lòng liên hệ BCN';

export const ALUMNI_DISABLED_CTA_MESSAGE =
  'Hoạt động chỉ dành cho thành viên đang hoạt động';

export type MemberRole = 'editor' | 'member';
export type MemberStatus = 'active' | 'alumni' | 'locked';

export type CoreMemberSession = {
  userId: string;
  email: string;
  fullName: string;
  role: MemberRole;
  status: MemberStatus;
  isBcn: boolean;
  positionLabel: string | null;
};
