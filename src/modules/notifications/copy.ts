import type { ContestPhase } from '@/modules/logo-contest/types';
import type { EmitNotificationInput } from './types';

function formatDailyKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Builds natural-language notification when a public or internal event is published.
 */
export function buildEventCreatedNotification(input: {
  id: string;
  slug: string;
  title: string;
  visibility: 'public' | 'internal';
}): EmitNotificationInput {
  if (input.visibility === 'internal') {
    return {
      scope: 'members',
      category: 'event',
      title: 'Sự kiện nội bộ mới dành cho thành viên!',
      body: `CLB vừa mở sự kiện nội bộ «${input.title}». Vào xem thông tin chi tiết ngay nhé!`,
      href: `/su-kien/${input.slug}`,
      dedupeKey: `event:published:${input.id}`,
      metadata: { eventId: input.id, slug: input.slug, visibility: input.visibility },
    };
  }

  return {
    scope: 'public',
    category: 'event',
    title: 'CLB vừa có sự kiện mới!',
    body: `Sự kiện «${input.title}» vừa được đăng tải. Hãy vào xem chi tiết và tham gia cùng UET AI ngay nhé!`,
    href: `/su-kien/${input.slug}`,
    dedupeKey: `event:published:${input.id}`,
    metadata: { eventId: input.id, slug: input.slug, visibility: input.visibility },
  };
}

/**
 * Builds natural-language notification when a new published project or game is created.
 */
export function buildProjectCreatedNotification(input: {
  id: string;
  title: string;
  category: string;
}): EmitNotificationInput {
  if (input.category === 'game') {
    return {
      scope: 'public',
      category: 'project',
      title: 'Có trò chơi mới trong Thư viện CLB!',
      body: `Trò chơi «${input.title}» vừa ra mắt. Ghé ngay mục Dự án để chơi thử nhé!`,
      href: '/du-an',
      dedupeKey: `project:created:${input.id}`,
      metadata: { projectId: input.id, projectCategory: input.category },
    };
  }

  return {
    scope: 'public',
    category: 'project',
    title: 'Dự án mới của UET AI vừa lên sóng!',
    body: `CLB vừa giới thiệu dự án «${input.title}». Vào khám phá ngay xem các thành viên đang xây dựng gì nhé!`,
    href: '/du-an',
    dedupeKey: `project:created:${input.id}`,
    metadata: { projectId: input.id, projectCategory: input.category },
  };
}

/**
 * Builds natural-language notification when a new active partner is added.
 */
export function buildPartnerCreatedNotification(input: {
  id: string;
  name: string;
}): EmitNotificationInput {
  return {
    scope: 'public',
    category: 'partner',
    title: 'Chào đón đối tác mới của UET AI!',
    body: `CLB vừa kết nối thêm đối tác «${input.name}». Xem thông tin chi tiết tại trang Đối tác nhé!`,
    href: '/doi-tac',
    dedupeKey: `partner:created:${input.id}`,
    metadata: { partnerId: input.id },
  };
}

/**
 * Builds natural-language notification (daily deduped) when Club Introduction settings are updated.
 */
export function buildClubIntroUpdatedNotification(now: Date = new Date()): EmitNotificationInput {
  const dayKey = formatDailyKey(now);
  return {
    scope: 'public',
    category: 'club_intro',
    title: 'Trang Giới thiệu CLB vừa có cập nhật mới',
    body: 'Thông tin giới thiệu và hoạt động của CLB UET AI vừa được làm mới. Ghé xem ngay nhé!',
    href: '/gioi-thieu',
    dedupeKey: `club_intro:${dayKey}`,
    metadata: { date: dayKey },
  };
}

/**
 * Builds natural-language notification when an active org member is added to the Club Introduction.
 */
export function buildOrgMemberAddedNotification(input: {
  id: string;
  fullName: string;
  roleTitle: string;
}): EmitNotificationInput {
  return {
    scope: 'public',
    category: 'club_intro',
    title: 'Cập nhật đội ngũ CLB UET AI',
    body: `Thông tin nhân sự CLB vừa có cập nhật mới (${input.fullName} — ${input.roleTitle}). Ghé trang Giới thiệu để xem nhé!`,
    href: '/gioi-thieu',
    dedupeKey: `org_member:created:${input.id}`,
    metadata: { orgMemberId: input.id },
  };
}

/**
 * Builds broadcast notification for Logo Contest lifecycle phase transitions.
 */
export function buildContestPhaseNotification(input: {
  contestId: string;
  contestTitle: string;
  phase: ContestPhase;
}): EmitNotificationInput | null {
  const href = '/events/logo-contest';
  const baseMeta = { contestId: input.contestId, phase: input.phase };

  switch (input.phase) {
    case 'r1_submission':
      return {
        scope: 'active_members',
        category: 'logo_contest',
        title: 'Cổng nộp bài Cuộc thi Logo đã mở!',
        body: `«${input.contestTitle}» chính thức nhận bài dự thi Vòng 1 (tối đa 3 phương án 1:1). Gửi tác phẩm của bạn ngay nhé!`,
        href,
        dedupeKey: `logo_contest:phase:${input.contestId}:r1_submission`,
        metadata: baseMeta,
      };
    case 'r1_voting':
      return {
        scope: 'active_members',
        category: 'logo_contest',
        title: 'Bình chọn ẩn danh Vòng 1 Cuộc thi Logo đã mở!',
        body: 'Các bài dự thi hợp lệ đã sẵn sàng. Hãy vào xem và bình chọn cho những phương án bạn yêu thích nhất nhé!',
        href,
        dedupeKey: `logo_contest:phase:${input.contestId}:r1_voting`,
        metadata: baseMeta,
      };
    case 'r2_supplement':
      return {
        scope: 'active_members',
        category: 'logo_contest',
        title: 'Đã có danh sách Top lọt vào Chung kết Vòng 2!',
        body: 'Vòng 1 đã khép lại. Các tác giả lọt Top hãy nộp bổ sung ý nghĩa thiết kế và file .svg đúng hạn nhé!',
        href,
        dedupeKey: `logo_contest:phase:${input.contestId}:r2_supplement`,
        metadata: baseMeta,
      };
    case 'r2_voting':
      return {
        scope: 'active_members',
        category: 'logo_contest',
        title: 'Chung kết Vòng 2 Cuộc thi Logo chính thức bắt đầu!',
        body: 'Hãy đọc ý nghĩa thiết kế và bỏ 1 phiếu quyết định cho logo xứng đáng trở thành biểu tượng chính thức của CLB!',
        href,
        dedupeKey: `logo_contest:phase:${input.contestId}:r2_voting`,
        metadata: baseMeta,
      };
    case 'final_tiebreak':
      return {
        scope: 'active_members',
        category: 'logo_contest',
        title: 'Mở vòng bình chọn phụ Tie-break 24 giờ!',
        body: 'Có các phương án đồng điểm hạng #1 ở Chung kết! Hãy vào bỏ 1 phiếu để chọn ra Quán quân duy nhất nhé.',
        href,
        dedupeKey: `logo_contest:phase:${input.contestId}:final_tiebreak`,
        metadata: baseMeta,
      };
    case 'published':
      return {
        scope: 'members',
        category: 'logo_contest',
        title: 'Kết quả chính thức Cuộc thi Thiết kế Logo đã công bố!',
        body: 'Quán quân và bảng điểm minh bạch Chung kết Vòng 2 đã lên sóng. Vào chúc mừng tác giả và xem toàn bộ thư viện bài thi ngay!',
        href,
        dedupeKey: `logo_contest:phase:${input.contestId}:published`,
        metadata: baseMeta,
      };
    default:
      return null;
  }
}

/**
 * Builds personal notification when an author's submission passes or fails preliminary screening.
 */
export function buildSubmissionScreenedNotification(input: {
  submissionId: string;
  recipientMemberId: string;
  submissionTitle: string;
  decision: 'approved' | 'rejected';
  rejectionReason?: string | null;
}): EmitNotificationInput {
  if (input.decision === 'approved') {
    return {
      scope: 'personal',
      recipientMemberId: input.recipientMemberId,
      category: 'logo_contest',
      title: 'Bài dự thi của bạn đã qua duyệt sơ loại!',
      body: `Phương án «${input.submissionTitle}» đã hợp lệ và sẽ góp mặt trong vòng bình chọn ẩn danh Vòng 1.`,
      href: '/events/logo-contest',
      dedupeKey: `logo_contest:screen:${input.submissionId}`,
      metadata: { submissionId: input.submissionId, decision: 'approved' },
    };
  }

  return {
    scope: 'personal',
    recipientMemberId: input.recipientMemberId,
    category: 'logo_contest',
    title: 'Bài dự thi cần chỉnh sửa trước khi duyệt',
    body: `Phương án «${input.submissionTitle}» chưa đạt sơ loại (${input.rejectionReason ?? 'chưa đạt tiêu chí'}). Bạn có thể chỉnh sửa và nộp lại trong thời gian Vòng 1 nhé.`,
    href: '/events/logo-contest',
    dedupeKey: `logo_contest:screen:${input.submissionId}`,
    metadata: { submissionId: input.submissionId, decision: 'rejected' },
  };
}

/**
 * Builds personal notification to the submission author when a vote is cast,
 * reporting only the updated count on their own entry (never exposing voter identity).
 */
export function buildSubmissionVoteNotification(input: {
  contestId: string;
  round: 'r1' | 'r2' | 'final_tiebreak';
  submissionId: string;
  recipientMemberId: string;
  submissionTitle: string;
  currentVoteCount: number;
}): EmitNotificationInput {
  const roundLabel =
    input.round === 'r1'
      ? 'Vòng 1'
      : input.round === 'r2'
        ? 'Chung kết Vòng 2'
        : 'Vòng phụ Tie-break';

  return {
    scope: 'personal',
    recipientMemberId: input.recipientMemberId,
    category: 'logo_contest',
    title: 'Bài thi của bạn vừa nhận thêm lượt bình chọn!',
    body: `Phương án «${input.submissionTitle}» của bạn vừa được bình chọn ở ${roundLabel} (hiện đang có ${input.currentVoteCount} lượt bình chọn).`,
    href: '/events/logo-contest',
    dedupeKey: `logo_contest:vote:${input.contestId}:${input.round}:${input.submissionId}`,
    metadata: {
      contestId: input.contestId,
      round: input.round,
      submissionId: input.submissionId,
      currentVoteCount: input.currentVoteCount,
    },
  };
}

/**
 * Builds personal notification when an author's submission qualifies for Round 2 finals.
 */
export function buildFinalistSelectedNotification(input: {
  contestId: string;
  submissionId: string;
  recipientMemberId: string;
  submissionTitle: string;
  anonymousCode: string | null;
}): EmitNotificationInput {
  const codeLabel = input.anonymousCode ? ` (${input.anonymousCode})` : '';
  return {
    scope: 'personal',
    recipientMemberId: input.recipientMemberId,
    category: 'logo_contest',
    title: 'Chúc mừng! Bài thi của bạn đã lọt Top Vòng 2!',
    body: `Phương án «${input.submissionTitle}»${codeLabel} đã vào Chung kết Vòng 2. Hãy nộp bổ sung ý nghĩa thiết kế và file .svg đúng hạn nhé!`,
    href: '/events/logo-contest',
    dedupeKey: `logo_contest:finalist:${input.contestId}:${input.submissionId}`,
    metadata: { contestId: input.contestId, submissionId: input.submissionId },
  };
}

/**
 * Builds personal notification when BCN/Admin requests an SVG/meaning revision.
 */
export function buildSupplementRevisionNotification(input: {
  submissionId: string;
  recipientMemberId: string;
  submissionTitle: string;
  anonymousCode: string | null;
  reason: string;
}): EmitNotificationInput {
  const codeLabel = input.anonymousCode ? ` (${input.anonymousCode})` : '';
  return {
    scope: 'personal',
    recipientMemberId: input.recipientMemberId,
    category: 'logo_contest',
    title: 'Hồ sơ Vòng 2 cần bổ sung / chỉnh sửa lại',
    body: `Phương án «${input.submissionTitle}»${codeLabel} nhận yêu cầu chỉnh sửa hồ sơ Vòng 2: ${input.reason}`,
    href: '/events/logo-contest',
    dedupeKey: `logo_contest:sup_revision:${input.submissionId}`,
    metadata: { submissionId: input.submissionId },
  };
}

/**
 * Builds personal notification when a finalist is disqualified for overdue SVG supplement.
 */
export function buildOverdueDisqualifiedNotification(input: {
  submissionId: string;
  recipientMemberId: string;
  submissionTitle: string;
  anonymousCode: string | null;
}): EmitNotificationInput {
  const codeLabel = input.anonymousCode ? ` (${input.anonymousCode})` : '';
  return {
    scope: 'personal',
    recipientMemberId: input.recipientMemberId,
    category: 'logo_contest',
    title: 'Phương án của bạn bị loại do quá hạn bổ sung SVG',
    body: `Do quá thời hạn nộp hồ sơ bổ sung Vòng 2, phương án «${input.submissionTitle}»${codeLabel} đã bị loại khỏi danh sách Chung kết.`,
    href: '/events/logo-contest',
    dedupeKey: `logo_contest:disqualified:${input.submissionId}`,
    metadata: { submissionId: input.submissionId },
  };
}

/**
 * Builds personal notification when a reserve entry is promoted into Round 2 finals.
 */
export function buildReservePromotedNotification(input: {
  submissionId: string;
  recipientMemberId: string;
  submissionTitle: string;
  anonymousCode: string | null;
}): EmitNotificationInput {
  const codeLabel = input.anonymousCode ? ` (${input.anonymousCode})` : '';
  return {
    scope: 'personal',
    recipientMemberId: input.recipientMemberId,
    category: 'logo_contest',
    title: 'Tin vui! Phương án dự bị của bạn đã được đôn lên Vòng 2!',
    body: `Phương án «${input.submissionTitle}»${codeLabel} vừa được đôn vào Top Chung kết Vòng 2. Hãy vào nộp bổ sung ý nghĩa và file .svg ngay nhé!`,
    href: '/events/logo-contest',
    dedupeKey: `logo_contest:promoted:${input.submissionId}`,
    metadata: { submissionId: input.submissionId },
  };
}
