'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  RefreshCw,
  Trophy,
  X,
} from 'lucide-react';
import type { LogoContestWorkspaceDTO } from '@/modules/logo-contest/types';
import { ContestStageView } from './ContestStageView';
import { MySubmissionsTab } from './MySubmissionsTab';
import { OperationsTab } from './OperationsTab';
import { ScreeningTab } from './ScreeningTab';
import {
  ApiClientError,
  CONTEST_STEPPER_STAGES,
  PHASE_META,
  apiRequest,
  formatCountdownText,
  formatDateTimeVi,
  getStepperStageIndex,
  type ContestTabKey,
  type LightboxImageState,
} from './utils';

type LogoContestClientProps = {
  initialWorkspace: LogoContestWorkspaceDTO;
};

type StageBackdrop = 'light' | 'dark' | 'checker';

const STAGE_BACKDROP_OPTIONS: ReadonlyArray<{ key: StageBackdrop; label: string }> = [
  { key: 'light', label: 'Nền sáng' },
  { key: 'dark', label: 'Nền tối' },
  { key: 'checker', label: 'Ô bàn cờ' },
];

/**
 * Interactive Logo Contest workspace shell with editorial header card,
 * 5-stage stepper, role-adaptive tabs, live countdowns, toast banner, and
 * multi-backdrop lightbox inspection modal (Light / Dark / Checkerboard).
 */
export function LogoContestClient({ initialWorkspace }: LogoContestClientProps) {
  const [workspace, setWorkspace] = useState<LogoContestWorkspaceDTO>(initialWorkspace);
  const [activeTab, setActiveTab] = useState<ContestTabKey>('contest');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [lightbox, setLightbox] = useState<LightboxImageState | null>(null);
  const [stageBackdrop, setStageBackdrop] = useState<StageBackdrop>('light');
  const [refreshing, setRefreshing] = useState(false);
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setWorkspace(initialWorkspace);
  }, [initialWorkspace]);

  const { contest, viewer, ops } = workspace;
  const activeDeadlineIso =
    contest.phase === 'final_tiebreak'
      ? contest.tiebreakEndsAt
      : contest.phase !== 'published'
        ? contest.phaseDeadlineAt
        : null;

  useEffect(() => {
    if (!activeDeadlineIso) {
      setNowMs(null);
      return;
    }
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeDeadlineIso]);

  useEffect(() => {
    if (!lightbox) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setLightbox(null);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightbox]);

  const notify = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
  }, []);

  const refreshWorkspace = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await apiRequest<{ ok: true; workspace: LogoContestWorkspaceDTO }>(
        `/api/events/logo-contest?slug=${encodeURIComponent(workspace.contest.slug)}`,
      );
      if (data.workspace) {
        setWorkspace(data.workspace);
      }
    } catch (error) {
      const msg =
        error instanceof ApiClientError ? error.message : 'Không thể làm mới dữ liệu cuộc thi';
      setToast({ type: 'error', message: msg });
    } finally {
      setRefreshing(false);
    }
  }, [workspace.contest.slug]);

  const phaseMeta = PHASE_META[contest.phase];
  const currentStepIdx = getStepperStageIndex(contest.phase);
  const countdown = formatCountdownText(activeDeadlineIso, nowMs);

  const canShowMySubmissions = viewer.canParticipate;
  const canShowOps = viewer.canOperate && ops !== null;

  const resolvedTab: ContestTabKey =
    (activeTab === 'my_submissions' && !canShowMySubmissions) ||
    ((activeTab === 'screening' || activeTab === 'operations') && !canShowOps)
      ? 'contest'
      : activeTab;

  const tabs: Array<{ key: ContestTabKey; label: string; badge?: number }> = [
    { key: 'contest', label: 'Cuộc thi' },
    ...(canShowMySubmissions
      ? [{ key: 'my_submissions' as const, label: 'Bài nộp của tôi' }]
      : []),
    ...(canShowOps
      ? [
          {
            key: 'screening' as const,
            label: 'Duyệt sơ loại',
            badge: ops.pendingScreeningCount,
          },
          { key: 'operations' as const, label: 'Điều hành cuộc thi' },
        ]
      : []),
  ];

  const backdropClass =
    stageBackdrop === 'dark'
      ? 'artwork-stage-dark'
      : stageBackdrop === 'checker'
        ? 'artwork-stage-checker'
        : 'artwork-stage-light';

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Header Editorial Card */}
      <section className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-3xl space-y-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
              {contest.title}
            </h1>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${phaseMeta.badgeClass}`}
              >
                {phaseMeta.label}
              </span>
              {countdown && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-semibold tabular-nums ${
                    countdown.expired
                      ? 'border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] text-[var(--status-danger)]'
                      : 'border-[var(--border-strong)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary-ink)]'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{countdown.text}</span>
                </span>
              )}
            </div>

            {contest.description && (
              <p className="text-sm leading-relaxed text-[var(--ink-secondary)] sm:text-base">
                {contest.description}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-1 text-sm">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--accent-gold-ink)]">
                <Trophy className="h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                <span>{contest.prizeSummary}</span>
              </span>
              {activeDeadlineIso && (
                <span className="font-mono text-xs text-[var(--ink-secondary)]">
                  Mốc thời gian: {formatDateTimeVi(activeDeadlineIso)}
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {contest.coreEventSlug && (
              <Link
                href={`/su-kien/${contest.coreEventSlug}`}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--brand-primary-soft)] hover:text-[var(--brand-primary-ink)]"
              >
                <span>Xem thể lệ chi tiết</span>
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}

            <button
              type="button"
              onClick={() => void refreshWorkspace()}
              disabled={refreshing}
              title="Làm mới dữ liệu cuộc thi"
              aria-label="Làm mới dữ liệu cuộc thi"
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-sm font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--brand-teal)] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        {/* 5-Stage Progress Stepper */}
        <nav
          aria-label="Tiến trình cuộc thi"
          className="mt-6 border-t border-[var(--border-hairline)] pt-5"
        >
          <ol className="grid gap-2 sm:grid-cols-5">
            {CONTEST_STEPPER_STAGES.map((stage, idx) => {
              const isCompleted = idx < currentStepIdx || contest.phase === 'published';
              const isCurrent = idx === currentStepIdx && contest.phase !== 'published';
              return (
                <li
                  key={stage.key}
                  className={`flex items-center justify-center rounded-[6px] border px-2 py-2.5 text-center text-xs font-semibold transition-colors sm:whitespace-nowrap ${
                    isCurrent
                      ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary-ink)]'
                      : isCompleted
                        ? 'border-[var(--status-success)]/30 bg-[var(--status-success-soft)] text-[var(--status-success)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
                  }`}
                >
                  {stage.label}
                </li>
              );
            })}
          </ol>
        </nav>
      </section>

      {/* Role-Adaptive Tabs */}
      <div
        role="tablist"
        aria-label="Phân khu chức năng cuộc thi"
        className="flex flex-wrap gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2"
      >
        {tabs.map((tab) => {
          const isSelected = resolvedTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[6px] px-4 text-sm font-semibold transition-colors ${
                isSelected
                  ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && tab.badge > 0 && (
                <span
                  className={`inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-xs font-bold tabular-nums ${
                    isSelected
                      ? 'bg-[var(--brand-on-primary)] text-[var(--brand-primary)]'
                      : 'bg-[var(--accent-gold-soft)] text-[var(--accent-gold-ink)]'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Dismissible Fixed Toast Banner */}
      {toast && (
        <div
          role={toast.type === 'error' ? 'alert' : 'status'}
          className={`fixed right-4 bottom-4 z-50 flex w-[min(calc(100vw-2rem),28rem)] items-center justify-between gap-3 rounded-[10px] border px-4 py-3 text-sm font-medium shadow-[var(--shadow-popover)] ${
            toast.type === 'success'
              ? 'border-[var(--status-success)]/30 bg-[var(--status-success-soft)] text-[var(--status-success)]'
              : 'border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] text-[var(--status-danger)]'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Đóng thông báo"
            className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-[6px] hover:bg-black/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Active Tab Content */}
      {resolvedTab === 'contest' && (
        <ContestStageView
          workspace={workspace}
          nowMs={nowMs}
          onRefresh={refreshWorkspace}
          onSwitchTab={setActiveTab}
          onOpenLightbox={setLightbox}
          onNotify={notify}
        />
      )}

      {resolvedTab === 'my_submissions' && canShowMySubmissions && (
        <MySubmissionsTab
          phase={contest.phase}
          mySubmissions={workspace.mySubmissions}
          onRefresh={refreshWorkspace}
          onOpenLightbox={setLightbox}
          onNotify={notify}
        />
      )}

      {resolvedTab === 'screening' && canShowOps && (
        <ScreeningTab
          phase={contest.phase}
          screeningQueue={ops.screeningQueue}
          onRefresh={refreshWorkspace}
          onOpenLightbox={setLightbox}
          onNotify={notify}
        />
      )}

      {resolvedTab === 'operations' && canShowOps && (
        <OperationsTab
          workspace={workspace}
          nowMs={nowMs}
          onRefresh={refreshWorkspace}
          onNotify={notify}
        />
      )}

      {/* Full-Screen Accessible Lightbox Modal with Neutral Stage Switcher */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Xem phóng to ${lightbox.title}`}
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="relative w-full max-w-2xl overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-popover)] sm:p-6"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {lightbox.code && (
                  <span className="rounded-full bg-[var(--brand-primary)] px-3 py-0.5 font-mono text-xs font-bold text-[var(--brand-on-primary)]">
                    {lightbox.code}
                  </span>
                )}
                <h2 className="text-lg font-semibold tracking-tight text-[var(--ink-primary)]">
                  {lightbox.title || 'Xem phóng to logo'}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <div
                  role="group"
                  aria-label="Nền kiểm tra logo"
                  className="inline-flex rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5"
                >
                  {STAGE_BACKDROP_OPTIONS.map((option) => (
                    <button
                      key={option.key}
                      type="button"
                      onClick={() => setStageBackdrop(option.key)}
                      aria-pressed={stageBackdrop === option.key}
                      className={`min-h-[36px] cursor-pointer rounded-[4px] px-2.5 text-xs font-semibold transition-colors ${
                        stageBackdrop === option.key
                          ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)]'
                          : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setLightbox(null)}
                  aria-label="Đóng xem ảnh"
                  className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div
              className={`aspect-square w-full overflow-hidden rounded-[10px] border border-[var(--border-hairline)] ${backdropClass}`}
            >
              <img
                src={lightbox.imageUrl}
                alt={lightbox.title}
                className="h-full w-full object-contain p-4"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
