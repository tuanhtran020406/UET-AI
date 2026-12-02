import { describe, expect, it } from 'vitest';
import {
  buildClubMemberDirectory,
  classifyMemberRankTier,
  resolveDirectoryDepartmentKey,
} from '@/modules/club/member-directory';
import type { ClubOrgMemberRecord } from '@/modules/club/schemas';

function makeOrgMember(overrides: Partial<ClubOrgMemberRecord> = {}): ClubOrgMemberRecord {
  return {
    id: 'org-1',
    fullName: 'Nguyễn Văn A',
    roleTitle: 'Thành viên',
    groupType: 'department',
    departmentName: 'Ban Thành Viên',
    avatarUrl: null,
    bio: null,
    sortOrder: 0,
    isActive: true,
    ...overrides,
  };
}

describe('classifyMemberRankTier', () => {
  it('classifies leadership, head, deputy, member, and advisor titles accurately', () => {
    expect(classifyMemberRankTier('Chủ nhiệm CLB', 'bcn')).toBe('leadership');
    expect(classifyMemberRankTier('Phó Chủ nhiệm', 'bcn')).toBe('leadership');
    expect(classifyMemberRankTier('Trưởng ban Truyền Thông', 'department')).toBe('head');
    expect(classifyMemberRankTier('Phó ban Thành Viên', 'department')).toBe('deputy');
    expect(classifyMemberRankTier('Thành viên Tiểu ban Thiết kế', 'department')).toBe('member');
    expect(classifyMemberRankTier('Giảng viên cố vấn', 'advisor')).toBe('advisor');
  });
});

describe('resolveDirectoryDepartmentKey', () => {
  it('maps department and sub-team names into canonical department buckets', () => {
    expect(resolveDirectoryDepartmentKey('bcn', 'Ban Chủ Nhiệm')).toBe('bcn');
    expect(resolveDirectoryDepartmentKey('department', 'Ban Truyền Thông · Tiểu ban Thiết kế')).toBe(
      'media',
    );
    expect(resolveDirectoryDepartmentKey('department', 'Ban Thành Viên · Tiểu ban Chuyên môn')).toBe(
      'member',
    );
    expect(resolveDirectoryDepartmentKey('advisor', 'Ban Cố vấn')).toBe('advisor');
  });
});

describe('buildClubMemberDirectory', () => {
  it('orders members strictly by rank (Chủ nhiệm -> Trưởng ban -> Phó ban -> Thành viên -> Cố vấn) and merges whitelist members without duplicates', () => {
    const directory = buildClubMemberDirectory({
      orgMembers: [
        makeOrgMember({
          id: 'org-member',
          fullName: 'Lê Minh C',
          roleTitle: 'Thành viên',
          departmentName: 'Ban Thành Viên · Tiểu ban Tài chính',
          sortOrder: 1,
        }),
        makeOrgMember({
          id: 'org-deputy',
          fullName: 'Phạm Thị D',
          roleTitle: 'Phó ban',
          departmentName: 'Ban Truyền Thông',
          sortOrder: 2,
        }),
        makeOrgMember({
          id: 'org-head',
          fullName: 'Trần Anh Tuấn',
          roleTitle: 'Trưởng ban',
          departmentName: 'Ban Truyền Thông',
          avatarUrl: 'https://cdn.example.com/tuan.webp',
          sortOrder: 3,
        }),
        makeOrgMember({
          id: 'org-president',
          fullName: 'Nguyễn Chủ Nhiệm',
          roleTitle: 'Chủ nhiệm',
          groupType: 'bcn',
          departmentName: 'Ban Chủ Nhiệm',
          sortOrder: 0,
        }),
        makeOrgMember({
          id: 'org-inactive',
          fullName: 'Người Đã Ẩn',
          roleTitle: 'Thành viên',
          isActive: false,
        }),
      ],
      whitelistMembers: [
        {
          id: 'wl-dup',
          fullName: 'Trần Anh Tuấn',
          isBcn: true,
          positionLabel: 'Trưởng ban',
          department: 'Ban Truyền Thông',
          generation: 'K68',
        },
        {
          id: 'wl-new',
          fullName: 'Hoàng Tân Binh',
          isBcn: false,
          positionLabel: null,
          department: 'Ban Thành Viên',
          generation: 'K69',
        },
      ],
    });

    expect(directory.map((m) => m.fullName)).toEqual([
      'Nguyễn Chủ Nhiệm',
      'Trần Anh Tuấn',
      'Phạm Thị D',
      'Lê Minh C',
      'Hoàng Tân Binh',
    ]);
    expect(directory.map((m) => m.tier)).toEqual([
      'leadership',
      'head',
      'deputy',
      'member',
      'member',
    ]);
    // Keeps richer CMS avatar for deduplicated member and never attaches email
    expect(directory[1]?.avatarUrl).toBe('https://cdn.example.com/tuan.webp');
    expect('email' in (directory[4] as Record<string, unknown>)).toBe(false);
  });
});
