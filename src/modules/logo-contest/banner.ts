import type { EventSummaryDto } from '@/modules/events/types';
import type { CoreAdminSession, CoreMemberSession } from '@/modules/plugins';
import {
  createSupabaseLogoContestRepo,
  type PublishedContestSummaryRow,
} from './repository';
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
    badgeClass:
      'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]',
    ctaLabel: 'Cấu hình & Mở cuộc thi',
  },
  r1_submission: {
    label: 'Vòng 1: Nộp & Sơ loại',
    badgeClass:
      'border-[var(--border-strong)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary-ink)]',
    ctaLabel: 'Nộp bài dự thi ngay',
  },
  r1_voting: {
    label: 'Vòng 1: Bình chọn ẩn danh',
    badgeClass:
      'border-[var(--status-success)]/30 bg-[var(--status-success-soft)] text-[var(--status-success)]',
    ctaLabel: 'Bình chọn Vòng 1 ngay',
  },
  r1_tiebreak: {
    label: 'Phân xử đồng phiếu Vòng 1',
    badgeClass:
      'border-[var(--status-warning)]/30 bg-[var(--status-warning-soft)] text-[var(--status-warning)]',
    ctaLabel: 'Xem tiến độ Vòng 1',
  },
  r2_supplement: {
    label: 'Vòng 2: Bổ sung mô tả logo',
    badgeClass:
      'border-[var(--brand-teal)]/30 bg-[var(--brand-teal-soft)] text-[var(--brand-teal)]',
    ctaLabel: 'Vào xem Top Vòng 2',
  },
  r2_voting: {
    label: 'Vòng 2: Chung kết & Chấm điểm',
    badgeClass:
      'border-[var(--status-success)]/30 bg-[var(--status-success-soft)] text-[var(--status-success)]',
    ctaLabel: 'Vào Chung kết Vòng 2',
  },
  r2_locked: {
    label: 'Đã khóa sổ Vòng 2',
    badgeClass:
      'border-[var(--status-warning)]/30 bg-[var(--status-warning-soft)] text-[var(--status-warning)]',
    ctaLabel: 'Xem tiến độ Chung kết',
  },
  final_tiebreak: {
    label: 'Vòng phụ Tie-break 24 giờ',
    badgeClass:
      'border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] text-[var(--status-danger)]',
    ctaLabel: 'Bình chọn Tie-break 24h',
  },
  published: {
    label: 'Đã công bố kết quả',
    badgeClass:
      'border-[var(--accent-gold)]/30 bg-[var(--accent-gold-soft)] text-[var(--accent-gold-ink)]',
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

  if (contest.phase === 'draft' && !isAdmin) {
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

/**
 * Maps published Logo Contest seasons into compact internal Event cards for `/su-kien`.
 */
export function mapPublishedContestsToInternalEvents(
  contests: PublishedContestSummaryRow[],
): EventSummaryDto[] {
  return contests.map((row) => {
    const standings = row.final_snapshot_json?.standings ?? [];
    const finalists = standings.filter((s) => s.r2Status === 'finalist');
    const winner = standings.find((s) => s.isWinner) ?? finalists[0] ?? standings[0];
    const publishedAt =
      row.published_at ?? row.final_snapshot_json?.publishedAt ?? row.created_at ?? null;
    const finalistCount = finalists.length || row.finalist_quota || 0;

    let summary = 'Tổng kết kết quả Chung kết Cuộc thi Thiết kế Logo CLB UET AI.';
    if (winner?.authorName && finalistCount > 0) {
      summary = `Quán quân: ${winner.authorName} · Tổng kết Top ${finalistCount} phương án Chung kết Vòng 2.`;
    } else if (winner?.authorName) {
      summary = `Quán quân: ${winner.authorName} · Đã công bố bảng điểm Chung kết Vòng 2.`;
    }

    return {
      id: `logo-contest-archive-${row.id}`,
      slug: row.slug,
      href: `/events/logo-contest/ket-qua/${encodeURIComponent(row.slug)}`,
      title: row.title,
      summary,
      coverImageUrl: null,
      visibility: 'internal',
      lifecycleStatus: 'ended',
      timeBadge: 'Đã kết thúc',
      eventType: 'Cuộc thi Logo',
      tags: ['Cuộc thi Logo', 'Tổng kết'],
      startAt: publishedAt,
      endAt: publishedAt,
      format: 'online',
      location: 'Nội bộ CLB UET AI',
      isFeatured: false,
      hasRegistrationUrl: false,
      dynamicQrPath: '',
      createdAt: publishedAt ?? '',
      updatedAt: publishedAt ?? '',
    };
  });
}

/**
 * Safely loads archived & published Logo Contest summaries as internal Event cards for signed-in viewers.
 */
export async function safeListArchivedLogoContestEventsForViewer(viewer: {
  member: CoreMemberSession | null;
  admin: CoreAdminSession | null;
}): Promise<EventSummaryDto[]> {
  if (!viewer.admin && (!viewer.member || viewer.member.status === 'locked')) {
    return [];
  }

  try {
    const repo = createSupabaseLogoContestRepo();
    const published = repo.listPublishedContests ? await repo.listPublishedContests() : [];
    return mapPublishedContestsToInternalEvents(published);
  } catch {
    return [];
  }
}
