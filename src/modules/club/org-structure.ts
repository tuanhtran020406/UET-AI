export type ClubSubTeamInfo = {
  name: string;
  shortLabel: string;
  description: string;
  highlightBadge?: string;
};

export type ClubDepartmentInfo = {
  id: 'bcn' | 'media' | 'member';
  code: string;
  name: string;
  englishSubtitle: string;
  summary: string;
  responsibilities?: string[];
  subTeams?: ClubSubTeamInfo[];
  goodFitFor: string;
};

/**
 * Canonical 3-department organizational structure of UET AI Club
 * (Ban Chủ Nhiệm, Ban Truyền Thông, and Ban Thành Viên with sub-teams).
 */
export const CLUB_DEPARTMENTS: readonly ClubDepartmentInfo[] = [
  {
    id: 'bcn',
    code: 'BAN 01',
    name: 'Ban Chủ Nhiệm',
    englishSubtitle: 'Core Board · Điều hành chung',
    summary:
      'Định hướng chiến lược phát triển, điều phối liên ban và kết nối CLB với Khoa, phòng Lab và giảng viên cố vấn tại UET.',
    responsibilities: [
      'Hoạch định kế hoạch hoạt động và lộ trình đào tạo theo từng học kỳ gắn với lịch học của sinh viên UET.',
      'Điều phối nhịp nhàng giữa Ban Truyền Thông và Ban Thành Viên cùng các tiểu ban trực thuộc.',
      'Phê duyệt ngân sách, kết nối phòng thí nghiệm (Lab), giảng viên cố vấn và lắng nghe phản hồi thành viên.',
    ],
    goodFitFor:
      'Các bạn có tư duy bao quát, tính kỷ luật, tinh thần trách nhiệm cao và khả năng dẫn dắt tập thể.',
  },
  {
    id: 'media',
    code: 'BAN 02 · 2 TIỂU BAN + CHUYÊN MÔN',
    name: 'Ban Truyền Thông',
    englishSubtitle: 'Media & Communications',
    summary:
      'Kể câu chuyện AI bằng ngôn ngữ gần gũi, trực quan và xây dựng bộ nhận diện hình ảnh CLB qua 2 tiểu ban, đồng thời đóng góp nhân lực cho Tiểu ban Chuyên môn.',
    subTeams: [
      {
        name: '1. Tiểu ban Nội dung',
        shortLabel: 'Nội dung',
        description:
          'Biên tập chuỗi bài viết học thuật dễ hiểu, quản lý nội dung Fanpage và lên kịch bản truyền thông sự kiện.',
      },
      {
        name: '2. Tiểu ban Thiết kế',
        shortLabel: 'Thiết kế',
        description:
          'Thiết kế ấn phẩm truyền thông, infographic, poster sự kiện và giữ vững bộ nhận diện thương hiệu UET AI.',
      },
      {
        name: 'Tiểu ban Chuyên môn (liên ban)',
        shortLabel: 'Chuyên môn',
        highlightBadge: 'Lọc từ 2 ban',
        description:
          'Tuyển lọc thành viên kỹ thuật nổi bật từ cả Ban Truyền Thông & Ban Thành Viên để phụ trách Seminar, Paper Reading, dự án AI và Mentor tân binh.',
      },
    ],
    goodFitFor:
      'Các bạn sáng tạo nội dung, thích viết lách mạch lạc hoặc có tư duy thẩm mỹ và đam mê thiết kế đồ họa.',
  },
  {
    id: 'member',
    code: 'BAN 03 · 3 TIỂU BAN + CHUYÊN MÔN',
    name: 'Ban Thành Viên',
    englishSubtitle: 'Members, Operations & Core Specialist',
    summary:
      'Xương sống vận hành, quản trị nguồn lực, hợp tác đối ngoại và phát triển lực lượng chuyên môn AI cốt lõi của CLB.',
    subTeams: [
      {
        name: '1. Tiểu ban Tài chính',
        shortLabel: 'Tài chính',
        description:
          'Lập dự trù kinh phí, quản lý ngân sách và đảm bảo thu chi minh bạch cho mọi hoạt động CLB.',
      },
      {
        name: '2. Tiểu ban Đối ngoại',
        shortLabel: 'Đối ngoại',
        description:
          'Kết nối doanh nghiệp, diễn giả, cựu sinh viên UET, CLB bạn và tìm kiếm tài trợ cho hoạt động sinh viên.',
      },
      {
        name: '3. Tiểu ban Tổ chức Sự kiện',
        shortLabel: 'Tổ chức Sự kiện',
        description:
          'Lên kế hoạch, kịch bản và điều phối hậu cần cho Seminar, Workshop, tuyển quân và hoạt động gắn kết (bonding).',
      },
      {
        name: 'Tiểu ban Chuyên môn (liên ban)',
        shortLabel: 'Chuyên môn',
        highlightBadge: 'Lọc từ 2 ban',
        description:
          'Tuyển lọc nhân lực kỹ thuật xuất sắc từ cả Ban Truyền Thông & Ban Thành Viên để phụ trách Seminar chuyên sâu, Paper Reading, dự án AI và Mentor tân binh.',
      },
    ],
    goodFitFor:
      'Các bạn năng động, cẩn trọng, có kỹ năng tổ chức/đối ngoại/tài chính; Tiểu ban Chuyên môn tuyển nhân tố kỹ thuật nổi bật từ 2 ban.',
  },
] as const;

/**
 * Autocomplete suggestions for the `departmentName` field in CMS Org Member editor.
 */
export const DEPARTMENT_NAME_SUGGESTIONS: readonly string[] = [
  'Ban Chủ Nhiệm',
  'Ban Truyền Thông',
  'Ban Truyền Thông · Tiểu ban Nội dung',
  'Ban Truyền Thông · Tiểu ban Thiết kế',
  'Ban Thành Viên',
  'Ban Thành Viên · Tiểu ban Tài chính',
  'Ban Thành Viên · Tiểu ban Đối ngoại',
  'Ban Thành Viên · Tiểu ban Tổ chức Sự kiện',
  'Ban Thành Viên · Tiểu ban Chuyên môn',
  'Ban Cố vấn',
];

/**
 * Canonical 2-department options displayed to members in onboarding and Admin member forms.
 */
export const MEMBER_DEPARTMENT_SUGGESTIONS: readonly string[] = [
  'Ban Truyền Thông',
  'Ban Truyền Thông · Tiểu ban Nội dung',
  'Ban Truyền Thông · Tiểu ban Thiết kế',
  'Ban Thành Viên',
  'Ban Thành Viên · Tiểu ban Tài chính',
  'Ban Thành Viên · Tiểu ban Đối ngoại',
  'Ban Thành Viên · Tiểu ban Tổ chức Sự kiện',
  'Ban Thành Viên · Tiểu ban Chuyên môn',
];

function normalizeDeptKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ');
}

/**
 * Normalizes raw Google Sheets or form `BAN` values to the canonical 2-department
 * club structure (`Ban Truyền Thông` and `Ban Thành Viên` + sub-teams).
 * Unrecognized non-empty values are returned trimmed as-is.
 */
export function normalizeMemberDepartment(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) {
    return null;
  }

  const normalized = normalizeDeptKey(trimmed);

  if (normalized.includes('noi dung') || normalized.includes('content')) {
    return 'Ban Truyền Thông · Tiểu ban Nội dung';
  }
  if (normalized.includes('thiet ke') || normalized.includes('design')) {
    return 'Ban Truyền Thông · Tiểu ban Thiết kế';
  }
  if (
    normalized === 'tt' ||
    normalized === 'truyen thong' ||
    normalized === 'ban truyen thong' ||
    normalized === 'media'
  ) {
    return 'Ban Truyền Thông';
  }

  if (normalized.includes('tai chinh') || normalized.includes('finance')) {
    return 'Ban Thành Viên · Tiểu ban Tài chính';
  }
  if (normalized.includes('doi ngoai') || normalized.includes('external')) {
    return 'Ban Thành Viên · Tiểu ban Đối ngoại';
  }
  if (normalized.includes('su kien') || normalized.includes('event')) {
    return 'Ban Thành Viên · Tiểu ban Tổ chức Sự kiện';
  }
  if (normalized.includes('chuyen mon') || normalized.includes('ky thuat')) {
    return 'Ban Thành Viên · Tiểu ban Chuyên môn';
  }
  if (normalized === 'tv' || normalized === 'thanh vien' || normalized === 'ban thanh vien') {
    return 'Ban Thành Viên';
  }

  return trimmed;
}
