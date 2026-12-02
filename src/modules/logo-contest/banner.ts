import type { CoreAdminSession, CoreMemberSession } from '@/modules/plugins';
import { createSupabaseLogoContestRepo } from './repository';
import {
  DEFAULT_CONTEST_SLUG,
  type ContestPhase,
  type ContestRow,
} from './types';

export type LogoContestBannerSummary = {
  slug: string;
  title: string;
  description: string;
  prizeSummary: string;
  phase: ContestPhase;
  phaseLabel: string;
  phaseBadgeClass: string;
  deadlineIso: string | null;
  ctaLabel: string;
  href: '/events/logo-contest';
};

type BannerPhaseDisplay = {
  label: string;
  badgeClass: string;
  ctaLabel: string;
};

const BANNER_PHASE_DISPLAY: Record<ContestPhase, BannerPhaseDisplay> = {
  draft: {
    label: 'Chuẩn bị mở cổng',
    badgeClass: 'border-slate-200 bg-slate-100 text-slate-700',
    ctaLabel: 'Cấu hình & Mở cuộc thi',
  },
  r1_submission: {
    label: 'Vòng 1: Nộp & Sơ loại',
    badgeClass: 'border-[#BAE6FD] bg-[#E0F2FE] text-[#0369A1]',
    ctaLabel: 'Nộp bài dự thi ngay',
  },
  r1_voting: {
    label: 'Vòng 1: Bình chọn ẩn danh',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    ctaLabel: 'Bình chọn Vòng 1 ngay',
  },
  r1_tiebreak: {
    label: 'Phân xử đồng phiếu Vòng 1',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
    ctaLabel: 'Xem tiến độ Vòng 1',
  },
  r2_supplement: {
    label: 'Vòng 2: Bổ sung SVG & Ý nghĩa',
    badgeClass: 'border-[#BAE6FD] bg-[#E0F2FE] text-[#0369A1]',
    ctaLabel: 'Vào xem Top Vòng 2',
  },
  r2_voting: {
    label: 'Vòng 2: Chung kết & Chấm điểm',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    ctaLabel: 'Vào Chung kết Vòng 2',
  },
  r2_locked: {
    label: 'Đã khóa sổ Vòng 2',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
    ctaLabel: 'Xem tiến độ Chung kết',
  },
  final_tiebreak: {
    label: 'Vòng phụ Tie-break 24 giờ',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-700',
    ctaLabel: 'Bình chọn Tie-break 24h',
  },
  published: {
    label: 'Đã công bố kết quả',
    badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-700',
    ctaLabel: 'Xem kết quả & Lưu trữ',
  },
};

export type ContestBannerSource = Pick<
  ContestRow,
  | 'slug'
  | 'title'
  | 'description'
  | 'prize_summary'
  | 'phase'
  | 'phase_deadline_at'
  | 'tiebreak_ends_at'
>;

/**
 * Pure RBAC & phase gate determining whether the `/su-kien` Logo Contest banner
 * should be shown to the current viewer.
 */
export function resolveLogoContestBannerForViewer(
  contest: ContestBannerSource | null,
  viewer: { member: CoreMemberSession | null; admin: CoreAdminSession | null },
): LogoContestBannerSummary | null {
  if (!contest) {
    return null;
  }

  const isAdmin = viewer.admin !== null;
  const member = viewer.member;

  if (!isAdmin && (!member || member.status === 'locked')) {
    return null;
  }

  if (!isAdmin && member?.status === 'alumni' && contest.phase !== 'published') {
    return null;
  }

  const isBcn = member?.status === 'active' && member.isBcn;
  if (contest.phase === 'draft' && !isAdmin && !isBcn) {
    return null;
  }

  const display = BANNER_PHASE_DISPLAY[contest.phase];
  const deadlineIso =
    contest.phase === 'final_tiebreak'
      ? contest.tiebreak_ends_at
      : contest.phase !== 'published'
        ? contest.phase_deadline_at
        : null;

  return {
    slug: contest.slug,
    title: contest.title,
    description: contest.description,
    prizeSummary: contest.prize_summary,
    phase: contest.phase,
    phaseLabel: display.label,
    phaseBadgeClass: display.badgeClass,
    deadlineIso,
    ctaLabel: display.ctaLabel,
    href: '/events/logo-contest',
  };
}

/**
 * Safely loads the Logo Contest banner for `/su-kien`, skipping DB reads for guests/locked users
 * and returning `null` on any lookup error.
 */
export async function safeGetLogoContestBannerForViewer(viewer: {
  member: CoreMemberSession | null;
  admin: CoreAdminSession | null;
}): Promise<LogoContestBannerSummary | null> {
  if (!viewer.admin && (!viewer.member || viewer.member.status === 'locked')) {
    return null;
  }

  try {
    const contest = await createSupabaseLogoContestRepo().findContestBySlug(DEFAULT_CONTEST_SLUG);
    return resolveLogoContestBannerForViewer(contest, viewer);
  } catch {
    return null;
  }
}
