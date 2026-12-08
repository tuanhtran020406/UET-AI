'use client';

import React, { useState } from 'react';
import { Sparkles, Upload } from 'lucide-react';
import {
  SCREENING_HARD_RULES,
  type LogoContestWorkspaceDTO,
  type PublishedSubmissionDTO,
} from '@/modules/logo-contest/types';
import {
  FinalTiebreakStageView,
  R1TiebreakStageView,
  R1VotingStageView,
  R2LockedStageView,
  R2SupplementStageView,
  R2VotingStageView,
} from './ContestGalleryCards';
import { R1CutoffRulesCard } from './ContestRuleCards';
import { PublishedStandingsView } from './PublishedStandingsView';
import {
  ApiClientError,
  apiRequest,
  type ContestTabKey,
  type LightboxImageState,
  type NotifyFn,
} from './utils';

type ContestStageViewProps = {
  workspace: LogoContestWorkspaceDTO;
  nowMs: number | null;
  onRefresh: () => Promise<void>;
  onSwitchTab: (tab: ContestTabKey) => void;
  onOpenLightbox: (image: LightboxImageState) => void;
  onNotify: NotifyFn;
};

/**
 * Stage-aware public/member gallery and action view inside the Cuộc thi tab.
 */
export function ContestStageView({
  workspace,
  nowMs,
  onRefresh,
  onSwitchTab,
  onOpenLightbox,
  onNotify,
}: ContestStageViewProps) {
  const { contest, viewer, mySubmissions, gallerySubmissions } = workspace;
  const [votingId, setVotingId] = useState<string | null>(null);
  const isAnyVotePending = votingId !== null;

  async function handleToggleVote(submissionId: string) {
    setVotingId(submissionId);
    try {
      await apiRequest('/api/events/logo-contest/votes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ submissionId }),
      });
      await onRefresh();
    } catch (error) {
      const msg = error instanceof ApiClientError ? error.message : 'Không thể ghi nhận bình chọn';
      onNotify('error', msg);
    } finally {
      setVotingId(null);
    }
  }

  if (contest.phase === 'draft') {
    return (
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-sm sm:p-8">
        <div className="flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-teal)]">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[var(--ink-primary)]">
              Cuộc thi chuẩn bị mở cổng nộp bài
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
              Ban Tổ chức đang hoàn tất cấu hình và thể lệ chi tiết. Hãy chuẩn bị sẵn ý tưởng thiết
              kế logo (PNG/JPG) để tham gia ngay khi cổng nộp bài chính thức mở!
            </p>
            <div className="mt-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 text-sm text-[var(--ink-secondary)]">
              <p className="font-semibold text-[var(--ink-primary)]">Giải thưởng dự kiến:</p>
              <p className="mt-1">{contest.prizeSummary}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (contest.phase === 'r1_submission') {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-sm sm:p-8">
          <h2 className="text-lg font-bold text-[var(--ink-primary)]">
            Thể lệ nộp bài Vòng 1 — Thiết kế Logo CLB UET AI
          </h2>
          <p className="mt-2 text-sm text-[var(--ink-secondary)]">
            Cổng nhận bài đang mở. Tất cả bài dự thi đều được gắn mã ẩn danh trước khi bước vào
            bình chọn Vòng 1.
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand-primary-ink)]">
                Định dạng ảnh
              </p>
              <p className="mt-1 text-sm font-medium text-[var(--ink-primary)]">
                PNG hoặc JPG rõ nét (tối đa 10MB)
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand-primary-ink)]">
                Số lượng tối đa
              </p>
              <p className="mt-1 text-sm font-medium text-[var(--ink-primary)]">
                Tối đa 3 phương án / thành viên
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand-primary-ink)]">
                Công cụ thiết kế
              </p>
              <p className="mt-1 text-sm font-medium text-[var(--ink-primary)]">
                Cho phép sử dụng AI hỗ trợ thiết kế
              </p>
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
            <p className="text-sm font-semibold text-[var(--ink-primary)]">5 tiêu chí duyệt sơ loại:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[var(--ink-secondary)]">
              {SCREENING_HARD_RULES.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          </div>

          {viewer.canParticipate && (
            <div className="mt-6">
              <button
                type="button"
                onClick={() => onSwitchTab('my_submissions')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)]"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>Chuyển tới Bài nộp của tôi ({mySubmissions.length}/3)</span>
              </button>
            </div>
          )}
        </div>

        <R1CutoffRulesCard />
      </div>
    );
  }

  if (contest.phase === 'r1_voting') {
    return (
      <R1VotingStageView
        viewer={viewer}
        gallerySubmissions={gallerySubmissions}
        votingId={votingId}
        isAnyVotePending={isAnyVotePending}
        onToggleVote={handleToggleVote}
        onOpenLightbox={onOpenLightbox}
      />
    );
  }

  if (contest.phase === 'r1_tiebreak') {
    return (
      <R1TiebreakStageView
        viewer={viewer}
        gallerySubmissions={gallerySubmissions}
        onSwitchTab={onSwitchTab}
      />
    );
  }

  if (contest.phase === 'r2_supplement') {
    return (
      <R2SupplementStageView
        mySubmissions={mySubmissions}
        gallerySubmissions={gallerySubmissions}
        onSwitchTab={onSwitchTab}
        onOpenLightbox={onOpenLightbox}
      />
    );
  }

  if (contest.phase === 'r2_voting') {
    return (
      <R2VotingStageView
        viewer={viewer}
        gallerySubmissions={gallerySubmissions}
        votingId={votingId}
        isAnyVotePending={isAnyVotePending}
        onToggleVote={handleToggleVote}
        onRefresh={onRefresh}
        onOpenLightbox={onOpenLightbox}
        onNotify={onNotify}
      />
    );
  }

  if (contest.phase === 'r2_locked') {
    return <R2LockedStageView gallerySubmissions={gallerySubmissions} />;
  }

  if (contest.phase === 'final_tiebreak') {
    return (
      <FinalTiebreakStageView
        contest={contest}
        viewer={viewer}
        gallerySubmissions={gallerySubmissions}
        nowMs={nowMs}
        votingId={votingId}
        isAnyVotePending={isAnyVotePending}
        onToggleVote={handleToggleVote}
        onOpenLightbox={onOpenLightbox}
      />
    );
  }

  // phase === 'published'
  return (
    <PublishedStandingsView
      contest={contest}
      viewer={viewer}
      publishedList={gallerySubmissions as PublishedSubmissionDTO[]}
      onOpenLightbox={onOpenLightbox}
    />
  );
}
