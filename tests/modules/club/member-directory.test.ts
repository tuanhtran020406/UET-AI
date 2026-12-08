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

  it('keeps distinct whitelist members who share the exact same Vietnamese fullName', () => {
    const directory = buildClubMemberDirectory({
      orgMembers: [],
      whitelistMembers: [
        {
          id: 'wl-a',
          fullName: 'Nguyễn Minh Anh',
          isBcn: false,
          positionLabel: 'Thành viên',
          department: 'Ban Thành Viên',
          generation: 'K68',
        },
        {
          id: 'wl-b',
          fullName: 'Nguyễn Minh Anh',
          isBcn: false,
          positionLabel: 'Thành viên',
          department: 'Ban Truyền Thông',
          generation: 'K69',
        },
      ],
    });

    expect(directory).toHaveLength(2);
    expect(directory.map((m) => m.id)).toEqual(['member:wl-a', 'member:wl-b']);
  });

  it('formats cohortClassMajor and bio cleanly and skips whitelist rows with empty fullName', () => {
    const directory = buildClubMemberDirectory({
      orgMembers: [],
      whitelistMembers: [
        {
          id: 'manual-pending',
          fullName: '   ',
          isBcn: false,
          positionLabel: null,
          department: 'Ban Thành Viên',
          generation: null,
        },
        {
          id: 'onboarded-1',
          fullName: 'Phạm Bảo Anh',
          isBcn: false,
          positionLabel: null,
          department: 'Ban Thành Viên · Tiểu ban Chuyên môn',
          generation: 'Gen 9',
          cohortClassMajor: 'K69 - AI1 - Trí tuệ nhân tạo',
          bio: 'Nghiên cứu Computer Vision và Multimodal.',
        },
      ],
    });

    expect(directory).toHaveLength(1);
    expect(directory[0]?.fullName).toBe('Phạm Bảo Anh');
    expect(directory[0]?.bio).toBe(
      'K69 - AI1 - Trí tuệ nhân tạo · Khóa / Gen: Gen 9 · Nghiên cứu Computer Vision và Multimodal.',
    );
  });

  it('deduplicates repeated orgMembers with the same name and keeps active members visible when removed from orgMembers', () => {
    const deduped = buildClubMemberDirectory({
      orgMembers: [
        makeOrgMember({
          id: 'org-first',
          fullName: 'Trần Anh Tuấn',
          roleTitle: 'Thành viên',
          departmentName: 'Ban Thành Viên',
        }),
        makeOrgMember({
          id: 'org-second',
          fullName: '  Trần Anh Tuấn ',
          roleTitle: 'Thành viên',
          departmentName: 'Ban Chủ Nhiệm',
        }),
      ],
      whitelistMembers: [
        {
          id: 'wl-tuan',
          fullName: 'Trần Anh Tuấn',
          isBcn: false,
          positionLabel: null,
          department: 'Ban Thành Viên',
          generation: 'K68',
        },
      ],
    });

    expect(deduped).toHaveLength(1);
    expect(deduped[0]?.id).toBe('org:org-first');

    const afterDeleteOrg = buildClubMemberDirectory({
      orgMembers: [],
      whitelistMembers: [
        {
          id: 'wl-tuan',
          fullName: 'Trần Anh Tuấn',
          isBcn: false,
          positionLabel: null,
          department: 'Ban Thành Viên',
          generation: 'K68',
        },
      ],
    });

    expect(afterDeleteOrg).toHaveLength(1);
    expect(afterDeleteOrg[0]?.id).toBe('member:wl-tuan');
    expect(afterDeleteOrg[0]?.fullName).toBe('Trần Anh Tuấn');
  });
});
