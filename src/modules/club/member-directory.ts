import type { ClubOrgGroupType, ClubOrgMemberRecord } from '@/modules/club/schemas';

export type MemberRankTier = 'leadership' | 'head' | 'deputy' | 'member' | 'advisor';
export type DirectoryDepartmentKey = 'bcn' | 'media' | 'member' | 'advisor' | 'other';

export type ClubDirectoryMember = {
  id: string;
  fullName: string;
  roleTitle: string;
  groupType: ClubOrgGroupType;
  departmentKey: DirectoryDepartmentKey;
  departmentName: string | null;
  avatarUrl: string | null;
  bio: string | null;
  tier: MemberRankTier;
  sortOrder: number;
};

export type WhitelistDirectorySourceRow = {
  id: string;
  fullName: string;
  isBcn: boolean;
  positionLabel: string | null;
  department: string | null;
  generation: string | null;
  cohortClassMajor?: string | null;
  school?: string | null;
  bio?: string | null;
};

export const MEMBER_RANK_TIERS: ReadonlyArray<{
  tier: MemberRankTier;
  label: string;
}> = [
  { tier: 'leadership', label: 'Chủ nhiệm & Phó Chủ nhiệm' },
  { tier: 'head', label: 'Trưởng ban & Trưởng tiểu ban' },
  { tier: 'deputy', label: 'Phó ban & Phó tiểu ban' },
  { tier: 'member', label: 'Thành viên' },
  { tier: 'advisor', label: 'Ban Cố vấn' },
];

export const DIRECTORY_DEPARTMENT_FILTERS: ReadonlyArray<{
  key: 'all' | DirectoryDepartmentKey;
  label: string;
}> = [
  { key: 'all', label: 'Tất cả' },
  { key: 'bcn', label: 'Ban Chủ Nhiệm' },
  { key: 'media', label: 'Ban Truyền Thông' },
  { key: 'member', label: 'Ban Thành Viên' },
  { key: 'advisor', label: 'Ban Cố vấn' },
  { key: 'other', label: 'Khác' },
];

const RANK_ORDER: Record<MemberRankTier, number> = {
  leadership: 0,
  head: 1,
  deputy: 2,
  member: 3,
  advisor: 4,
};

function normalizeVi(input: string | null | undefined): string {
  return (input ?? '')
    .normalize('NFC')
    .trim()
    .toLowerCase();
}

/**
 * Classifies a member into a display rank tier:
 * Chủ nhiệm / Phó Chủ nhiệm -> Trưởng ban -> Phó ban -> Thành viên -> Ban Cố vấn.
 */
export function classifyMemberRankTier(
  roleTitle: string | null | undefined,
  groupType: ClubOrgGroupType,
): MemberRankTier {
  const normalizedRole = normalizeVi(roleTitle);

  if (groupType === 'advisor' || normalizedRole.includes('cố vấn') || normalizedRole.includes('advisor')) {
    return 'advisor';
  }

  if (
    normalizedRole.includes('chủ nhiệm') ||
    normalizedRole.includes('president') ||
    normalizedRole.includes('chair')
  ) {
    return 'leadership';
  }

  if (
    normalizedRole.includes('trưởng') ||
    normalizedRole.includes('head') ||
    normalizedRole.includes('lead')
  ) {
    return 'head';
  }

  if (normalizedRole.includes('phó') || normalizedRole.includes('vice') || normalizedRole.includes('deputy')) {
    return 'deputy';
  }

  return 'member';
}

/**
 * Resolves which canonical club department bucket a directory member belongs to.
 */
export function resolveDirectoryDepartmentKey(
  groupType: ClubOrgGroupType,
  departmentName: string | null | undefined,
): DirectoryDepartmentKey {
  if (groupType === 'advisor') {
    return 'advisor';
  }

  const normalizedDept = normalizeVi(departmentName);

  if (
    normalizedDept.includes('truyền thông') ||
    normalizedDept.includes('nội dung') ||
    normalizedDept.includes('thiết kế') ||
    normalizedDept.includes('media')
  ) {
    return 'media';
  }

  if (
    normalizedDept.includes('thành viên') ||
    normalizedDept.includes('tài chính') ||
    normalizedDept.includes('đối ngoại') ||
    normalizedDept.includes('tổ chức sự kiện') ||
    normalizedDept.includes('chuyên môn')
  ) {
    return 'member';
  }

  if (
    groupType === 'bcn' ||
    normalizedDept.includes('chủ nhiệm') ||
    normalizedDept.includes('bcn')
  ) {
    return 'bcn';
  }

  return 'other';
}

function compareDirectoryMembers(a: ClubDirectoryMember, b: ClubDirectoryMember): number {
  const rankDiff = RANK_ORDER[a.tier] - RANK_ORDER[b.tier];
  if (rankDiff !== 0) {
    return rankDiff;
  }

  if (a.sortOrder !== b.sortOrder) {
    return a.sortOrder - b.sortOrder;
  }

  return a.fullName.localeCompare(b.fullName, 'vi', { sensitivity: 'base' });
}

/**
 * Merges active CMS org members with active Whitelist members into a safe,
 * email-free club directory sorted strictly by rank (Leadership -> Head -> Deputy -> Member -> Advisor).
 */
export function buildClubMemberDirectory(input: {
  orgMembers: ClubOrgMemberRecord[];
  whitelistMembers?: WhitelistDirectorySourceRow[];
}): ClubDirectoryMember[] {
  const directory: ClubDirectoryMember[] = [];
  const seenOrgNames = new Set<string>();
  const seenWhitelistIds = new Set<string>();

  for (const org of input.orgMembers) {
    if (!org.isActive) continue;
    const fullName = org.fullName.trim();
    if (!fullName) continue;

    const normalizedName = normalizeVi(fullName);
    if (seenOrgNames.has(normalizedName)) {
      continue;
    }
    seenOrgNames.add(normalizedName);

    const roleTitle = org.roleTitle.trim() || 'Thành viên';
    directory.push({
      id: `org:${org.id}`,
      fullName,
      roleTitle,
      groupType: org.groupType,
      departmentKey: resolveDirectoryDepartmentKey(org.groupType, org.departmentName),
      departmentName: org.departmentName?.trim() || null,
      avatarUrl: org.avatarUrl,
      bio: org.bio?.trim() || null,
      tier: classifyMemberRankTier(roleTitle, org.groupType),
      sortOrder: org.sortOrder,
    });
  }

  for (const member of input.whitelistMembers ?? []) {
    const fullName = member.fullName.trim();
    if (!fullName) continue;

    const normalizedName = normalizeVi(fullName);
    if (seenOrgNames.has(normalizedName) || seenWhitelistIds.has(member.id)) {
      continue;
    }
    seenWhitelistIds.add(member.id);

    const groupType: ClubOrgGroupType = member.isBcn ? 'bcn' : 'department';
    const roleTitle =
      member.positionLabel?.trim() || (member.isBcn ? 'Ban Chủ Nhiệm' : 'Thành viên');
    const departmentName = member.department?.trim() || (member.isBcn ? 'Ban Chủ Nhiệm' : null);
    const generation = member.generation?.trim();
    const cohortClassMajor = member.cohortClassMajor?.trim();
    const school = member.school?.trim();
    const selfBio = member.bio?.trim();
    const metaParts = [
      cohortClassMajor,
      school,
      generation ? `Khóa / Gen: ${generation}` : '',
    ].filter(Boolean);
    const bioText = [...metaParts, selfBio].filter(Boolean).join(' · ') || null;

    directory.push({
      id: `member:${member.id}`,
      fullName,
      roleTitle,
      groupType,
      departmentKey: resolveDirectoryDepartmentKey(groupType, departmentName),
      departmentName,
      avatarUrl: null,
      bio: bioText,
      tier: classifyMemberRankTier(roleTitle, groupType),
      sortOrder: 10_000,
    });
  }

  return directory.sort(compareDirectoryMembers);
}
