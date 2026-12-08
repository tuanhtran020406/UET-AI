'use client';

import React from 'react';
import { Check, Clock, Vote, ZoomIn } from 'lucide-react';
import type {
  AnonymousSubmissionDTO,
  LogoContestWorkspaceDTO,
} from '@/modules/logo-contest/types';
import { BcnJudgeScorePanel } from './BcnJudgeScorePanel';
import { R1CutoffRulesCard, R2ScoringGuideCard } from './ContestRuleCards';
import {
  SUPPLEMENT_STATUS_META,
  formatCountdownText,
  type ContestTabKey,
  type LightboxImageState,
  type NotifyFn,
} from './utils';

export function R1VotingStageView({
  viewer,
  gallerySubmissions,
  votingId,
  isAnyVotePending,
  onToggleVote,
  onOpenLightbox,
}: {
  viewer: LogoContestWorkspaceDTO['viewer'];
  gallerySubmissions: AnonymousSubmissionDTO[];
  votingId: string | null;
  isAnyVotePending: boolean;
  onToggleVote: (submissionId: string) => void;
  onOpenLightbox: (image: LightboxImageState) => void;
}) {
  const r1CounterText = `Đã chọn ${viewer.r1VotesUsed}/${viewer.r1VoteLimit} phiếu${
    viewer.r1VoteLimit > 3 ? ' (BCN)' : ''
  }`;

  return (
    <div className="space-y-5">
      <div className="sticky top-[72px] z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--brand-primary-soft)]/95 px-4 py-3 shadow-sm backdrop-blur-sm">
        <div>
          <p className="text-sm font-bold text-[var(--brand-primary-ink)]">Bình chọn ẩn danh Vòng 1</p>
          <p className="text-xs text-[var(--ink-secondary)]">
            Nhấn vào phương án bạn yêu thích để bình chọn hoặc bỏ chọn. Không thể tự vote bài của
            mình.
          </p>
        </div>
        {viewer.canVoteR1 ? (
          <span className="inline-flex min-h-[36px] items-center rounded-full border border-[var(--brand-primary)]/30 bg-[var(--bg-surface)] px-3.5 text-sm font-bold text-[var(--brand-teal)]">
            {r1CounterText}
          </span>
        ) : (
          <span className="inline-flex min-h-[36px] items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--ink-secondary)]">
            Chế độ xem điều hành
          </span>
        )}
      </div>

      <R1CutoffRulesCard />

      {gallerySubmissions.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--ink-secondary)]">
          Chưa có bài dự thi nào được hiển thị.
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {gallerySubmissions.map((item) => {
            const isBusy = votingId === item.id;
            return (
              <article
                key={item.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="relative aspect-square w-full artwork-stage-light">
                  <img
                    src={item.imageUrl}
                    alt="Logo dự thi"
                    className="h-full w-full object-contain p-3"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onOpenLightbox({
                        imageUrl: item.imageUrl,
                        title: 'Xem phóng to logo',
                        code: null,
                      })
                    }
                    aria-label="Phóng to ảnh logo dự thi"
                    className="absolute bottom-3 right-3 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 text-[var(--ink-primary)] shadow-sm hover:bg-[var(--brand-primary-soft)] hover:text-[var(--brand-teal)]"
                  >
                    <ZoomIn className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {(item.isOwnSubmission || viewer.canVoteR1) && (
                  <div className="flex flex-1 flex-col justify-end gap-3 p-4">
                    {item.isOwnSubmission && (
                      <span className="inline-block self-start rounded-full border border-[var(--border-strong)] bg-[var(--brand-primary-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-primary-ink)]">
                        Bài của bạn
                      </span>
                    )}

                    {viewer.canVoteR1 && (
                      <button
                        type="button"
                        disabled={item.isOwnSubmission || isAnyVotePending}
                        onClick={() => onToggleVote(item.id)}
                        className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
                          item.isOwnSubmission
                            ? 'cursor-not-allowed border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
                            : item.hasVoted
                              ? 'border border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white hover:bg-[var(--brand-primary-hover)]'
                              : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[var(--brand-primary)] hover:bg-[var(--brand-primary-soft)]'
                        } disabled:opacity-70`}
                      >
                        {item.hasVoted ? (
                          <Check className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Vote className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>
                          {item.isOwnSubmission
                            ? 'Bài của bạn'
                            : isBusy
                              ? 'Đang lưu...'
                              : item.hasVoted
                                ? 'Đã bình chọn'
                                : 'Bình chọn'}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function R1TiebreakStageView({
  viewer,
  gallerySubmissions,
  onSwitchTab,
}: {
  viewer: LogoContestWorkspaceDTO['viewer'];
  gallerySubmissions: AnonymousSubmissionDTO[];
  onSwitchTab: (tab: ContestTabKey) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[var(--status-warning)]/30 bg-[var(--status-warning-soft)] p-6 shadow-sm">
        <h2 className="text-lg font-bold text-[var(--status-warning)]">
          Đang phân xử đồng phiếu ranh giới Vòng 1
        </h2>
        <p className="mt-1.5 text-sm text-[var(--status-warning)]">
          Có nhiều phương án bằng phiếu tại ngưỡng vào Vòng 2. Ban Chủ nhiệm / Quản trị viên đang
          xem xét phân xử để chốt danh sách Top Vòng 2.
        </p>
        {viewer.canOperate && (
          <button
            type="button"
            onClick={() => onSwitchTab('operations')}
            className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-amber-700 px-4 text-sm font-semibold text-white hover:bg-amber-800"
          >
            Mở Điều hành cuộc thi để phân xử
          </button>
        )}
      </div>

      {gallerySubmissions.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {gallerySubmissions.map((item) => (
            <div
              key={item.id}
              className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 shadow-sm"
            >
              <div className="relative aspect-square w-full rounded-[8px] border border-[var(--border-hairline)] artwork-stage-light">
                <img
                  src={item.imageUrl}
                  alt="Logo dự thi"
                  className="h-full w-full object-contain p-2"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function R2SupplementStageView({
  mySubmissions,
  gallerySubmissions,
  onSwitchTab,
  onOpenLightbox,
}: {
  mySubmissions: LogoContestWorkspaceDTO['mySubmissions'];
  gallerySubmissions: AnonymousSubmissionDTO[];
  onSwitchTab: (tab: ContestTabKey) => void;
  onOpenLightbox: (image: LightboxImageState) => void;
}) {
  const myPendingFinalists = mySubmissions.filter(
    (s) => s.r2Status === 'finalist' && s.supplementStatus !== 'submitted',
  );

  return (
    <div className="space-y-6">
      {myPendingFinalists.length > 0 && (
        <div className="rounded-2xl border border-[var(--brand-primary)]/40 bg-[var(--brand-primary-soft)] p-5 shadow-sm">
          <h2 className="text-base font-bold text-[var(--brand-primary-ink)]">
            Chúc mừng! Bạn có {myPendingFinalists.length} phương án vào Top Vòng 2 cần bổ sung hồ
            sơ
          </h2>
          <p className="mt-1 text-sm text-[var(--ink-primary)]">
            Vui lòng nộp phần giải thích ý nghĩa thiết kế logo đúng hạn để đủ điều kiện thi đấu
            Chung kết Vòng 2.
          </p>
          <button
            type="button"
            onClick={() => onSwitchTab('my_submissions')}
            className="mt-3 inline-flex min-h-[44px] items-center rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
          >
            Bổ sung mô tả logo ngay
          </button>
        </div>
      )}

      <R2ScoringGuideCard />

      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-sm">
        <h2 className="text-lg font-bold text-[var(--ink-primary)]">
          Danh sách Top Vòng 2 (Đang hoàn thiện mô tả logo)
        </h2>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Các tác giả lọt vào Vòng 2 đang bổ sung phần giải thích ý nghĩa thiết kế trước khi mở
          bình chọn Chung kết.
        </p>

        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {gallerySubmissions.map((item) => {
            const supMeta = SUPPLEMENT_STATUS_META[item.supplementStatus];
            return (
              <article
                key={item.id}
                className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-sm"
              >
                <div className="relative aspect-square artwork-stage-light">
                  <img
                    src={item.imageUrl}
                    alt="Logo dự thi"
                    className="h-full w-full object-contain p-3"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onOpenLightbox({
                        imageUrl: item.imageUrl,
                        title: 'Xem phóng to logo',
                        code: null,
                      })
                    }
                    aria-label="Phóng to ảnh logo dự thi"
                    className="absolute bottom-3 right-3 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 text-[var(--ink-primary)] shadow-sm hover:bg-[var(--brand-primary-soft)]"
                  >
                    <ZoomIn className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="p-4">
                  <span
                    className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${supMeta.className}`}
                  >
                    Hồ sơ Vòng 2: {supMeta.label}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function R2VotingStageView({
  viewer,
  gallerySubmissions,
  votingId,
  isAnyVotePending,
  onToggleVote,
  onRefresh,
  onOpenLightbox,
  onNotify,
}: {
  viewer: LogoContestWorkspaceDTO['viewer'];
  gallerySubmissions: AnonymousSubmissionDTO[];
  votingId: string | null;
  isAnyVotePending: boolean;
  onToggleVote: (submissionId: string) => void;
  onRefresh: () => Promise<void>;
  onOpenLightbox: (image: LightboxImageState) => void;
  onNotify: NotifyFn;
}) {
  const votedCount = gallerySubmissions.filter((s) => s.hasVoted).length;

  return (
    <div className="space-y-6">
      {viewer.canScoreBcn && (
        <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--brand-primary-soft)] p-4 text-sm text-[var(--brand-primary-ink)]">
          <p className="font-bold">BCN chấm điểm chuyên môn thay vì bỏ phiếu Vòng 2</p>
          <p className="mt-1 text-xs text-[var(--ink-primary)]">
            Điểm thành viên chiếm 70% và điểm trung bình BCN chiếm 30% tổng điểm. Hãy đọc kỹ phần
            mô tả ý nghĩa logo của từng phương án trước khi chấm điểm.
          </p>
        </div>
      )}

      {viewer.canVoteR2 && (
        <div className="sticky top-[72px] z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--brand-primary-soft)]/95 px-4 py-3 shadow-sm backdrop-blur-sm">
          <div>
            <p className="text-sm font-bold text-[var(--brand-primary-ink)]">Bình chọn Chung kết Vòng 2</p>
            <p className="text-xs text-[var(--ink-secondary)]">
              Mỗi thành viên được chọn tối đa 1 phương án xuất sắc nhất.
            </p>
          </div>
          <span className="inline-flex min-h-[36px] items-center rounded-full border border-[var(--brand-primary)]/30 bg-[var(--bg-surface)] px-3.5 text-sm font-bold text-[var(--brand-teal)]">
            Đã chọn {votedCount}/1 phương án
          </span>
        </div>
      )}

      <R2ScoringGuideCard />

      <div className="space-y-6">
        {gallerySubmissions.map((item) => {
          const isBusy = votingId === item.id;
          return (
            <article
              key={item.id}
              className="grid gap-6 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm lg:grid-cols-[320px_1fr] lg:p-6"
            >
              <div className="relative aspect-square w-full overflow-hidden rounded-[8px] border border-[var(--border-hairline)] artwork-stage-light">
                <img
                  src={item.imageUrl}
                  alt="Logo dự thi"
                  className="h-full w-full object-contain p-4"
                />
                <button
                  type="button"
                  onClick={() =>
                    onOpenLightbox({
                      imageUrl: item.imageUrl,
                      title: 'Xem phóng to logo',
                      code: null,
                    })
                  }
                  aria-label="Phóng to ảnh logo dự thi"
                  className="absolute bottom-3 right-3 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 text-[var(--ink-primary)] shadow-sm hover:bg-[var(--brand-primary-soft)]"
                >
                  <ZoomIn className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-col justify-between">
                <div>
                  {item.isOwnSubmission && (
                    <div className="mb-3 flex justify-end">
                      <span className="rounded-full border border-[var(--border-strong)] bg-[var(--brand-primary-soft)] px-3 py-1 text-xs font-semibold text-[var(--brand-primary-ink)]">
                        Bài của bạn
                      </span>
                    </div>
                  )}

                  <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-secondary)]">
                      Ý nghĩa thiết kế
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[var(--ink-primary)]">
                      {item.meaningText || 'Chưa có mô tả ý nghĩa.'}
                    </p>
                  </div>
                </div>

                <div className="mt-4 space-y-3">
                  {viewer.canVoteR2 && (
                    <button
                      type="button"
                      disabled={item.isOwnSubmission || isAnyVotePending}
                      onClick={() => onToggleVote(item.id)}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-colors ${
                        item.isOwnSubmission
                          ? 'cursor-not-allowed border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
                          : item.hasVoted
                            ? 'bg-[var(--brand-primary)] text-white hover:bg-[var(--brand-primary-hover)]'
                            : 'border border-[var(--brand-primary)] bg-[var(--bg-surface)] text-[var(--brand-teal)] hover:bg-[var(--brand-primary-soft)]'
                      } disabled:opacity-70`}
                    >
                      {item.hasVoted ? (
                        <Check className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Vote className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>
                        {item.isOwnSubmission
                          ? 'Bài của bạn'
                          : isBusy
                            ? 'Đang lưu...'
                            : item.hasVoted
                              ? 'Đã chọn phương án này'
                              : 'Bình chọn phương án này'}
                      </span>
                    </button>
                  )}

                  {viewer.canScoreBcn && (
                    <BcnJudgeScorePanel
                      submission={item}
                      onSaved={onRefresh}
                      onNotify={onNotify}
                    />
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function R2LockedStageView({
  gallerySubmissions,
}: {
  gallerySubmissions: AnonymousSubmissionDTO[];
}) {
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[var(--status-warning)]/30 bg-[var(--status-warning-soft)] p-6 shadow-sm">
        <h2 className="text-lg font-bold text-[var(--status-warning)]">
          Vòng 2 đã khóa sổ, đang tổng hợp kết quả
        </h2>
        <p className="mt-1.5 text-sm text-[var(--status-warning)]">
          Hệ thống đã đóng cổng bình chọn & chấm điểm Vòng 2. Ban Tổ chức đang rà soát bảng tổng
          hợp trước khi công bố kết quả chính thức hoặc mở vòng Tie-break nếu có đồng điểm #1.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {gallerySubmissions.map((item) => (
          <div
            key={item.id}
            className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-sm"
          >
            <div className="relative aspect-square rounded-[8px] border border-[var(--border-hairline)] artwork-stage-light">
              <img
                src={item.imageUrl}
                alt="Logo dự thi"
                className="h-full w-full object-contain p-2"
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function FinalTiebreakStageView({
  contest,
  viewer,
  gallerySubmissions,
  nowMs,
  votingId,
  isAnyVotePending,
  onToggleVote,
  onOpenLightbox,
}: {
  contest: LogoContestWorkspaceDTO['contest'];
  viewer: LogoContestWorkspaceDTO['viewer'];
  gallerySubmissions: AnonymousSubmissionDTO[];
  nowMs: number | null;
  votingId: string | null;
  isAnyVotePending: boolean;
  onToggleVote: (submissionId: string) => void;
  onOpenLightbox: (image: LightboxImageState) => void;
}) {
  const countdown = formatCountdownText(contest.tiebreakEndsAt, nowMs);
  const isExpired = countdown?.expired ?? false;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-rose-900">
              Vòng phụ Tie-break phân định Quán quân (24 giờ)
            </h2>
            <p className="mt-1 text-sm text-rose-800">
              Các phương án dưới đây đang đồng tổng điểm cao nhất. Thành viên và BCN được chọn 1
              phương án để quyết định Quán quân chính thức.
            </p>
          </div>
          {countdown && (
            <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-rose-300 bg-[var(--bg-surface)] px-3.5 text-sm font-bold text-[var(--status-danger)]">
              <Clock className="h-4 w-4" aria-hidden="true" />
              {countdown.text}
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {gallerySubmissions.map((item) => {
          const isBusy = votingId === item.id;
          return (
            <article
              key={item.id}
              className="flex flex-col overflow-hidden rounded-2xl border-2 border-[var(--status-danger)]/30 bg-[var(--bg-surface)] p-5 shadow-sm"
            >
              <div className="relative aspect-square rounded-[8px] border border-[var(--border-hairline)] artwork-stage-light">
                <img
                  src={item.imageUrl}
                  alt="Logo dự thi"
                  className="h-full w-full object-contain p-4"
                />
                <span className="absolute left-3 top-3 rounded-full bg-rose-600 px-3 py-1 text-xs font-bold text-white">
                  Đồng hạng #1
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onOpenLightbox({
                      imageUrl: item.imageUrl,
                      title: 'Xem phóng to logo',
                      code: null,
                    })
                  }
                  aria-label="Phóng to ảnh logo dự thi"
                  className="absolute bottom-3 right-3 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 text-[var(--ink-primary)] shadow-sm hover:bg-[var(--brand-primary-soft)]"
                >
                  <ZoomIn className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {item.meaningText && (
                <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-[var(--ink-secondary)]">
                  {item.meaningText}
                </p>
              )}

              {viewer.canVoteTiebreak && (
                <button
                  type="button"
                  disabled={item.isOwnSubmission || isExpired || isAnyVotePending}
                  onClick={() => onToggleVote(item.id)}
                  className={`mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
                    item.isOwnSubmission || isExpired
                      ? 'cursor-not-allowed border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
                      : item.hasVoted
                        ? 'bg-rose-600 text-white hover:bg-rose-700'
                        : 'border border-rose-600 bg-[var(--bg-surface)] text-[var(--status-danger)] hover:bg-[var(--status-danger-soft)]'
                  } disabled:opacity-70`}
                >
                  {item.hasVoted ? (
                    <Check className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Vote className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {item.isOwnSubmission
                      ? 'Bài của bạn'
                      : isExpired
                        ? 'Đã hết thời gian bình chọn'
                        : isBusy
                          ? 'Đang lưu...'
                          : item.hasVoted
                            ? 'Đã chọn Quán quân'
                            : 'Bình chọn Tie-break'}
                  </span>
                </button>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
