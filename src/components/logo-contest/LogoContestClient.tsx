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

/**
 * Interactive Logo Contest workspace shell with header Bento card,
 * 5-stage stepper, role-adaptive tabs, live countdowns, toast banner, and lightbox.
 */
export function LogoContestClient({ initialWorkspace }: LogoContestClientProps) {
  const [workspace, setWorkspace] = useState<LogoContestWorkspaceDTO>(initialWorkspace);
  const [activeTab, setActiveTab] = useState<ContestTabKey>('contest');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [lightbox, setLightbox] = useState<LightboxImageState | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [nowMs, setNowMs] = useState<number | null>(null);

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

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Header Bento Card */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-sm sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-3xl space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${phaseMeta.badgeClass}`}
              >
                {phaseMeta.label}
              </span>
              {countdown && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                    countdown.expired
                      ? 'border-rose-200 bg-rose-50 text-rose-700'
                      : 'border-[#BAE6FD] bg-[#E0F2FE] text-[#0369A1]'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{countdown.text}</span>
                </span>
              )}
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-[#1E293B] sm:text-3xl">
              {contest.title}
            </h1>
            {contest.description && (
              <p className="text-sm leading-relaxed text-[#475569] sm:text-base">
                {contest.description}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-1 text-sm">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#0369A1]">
                <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{contest.prizeSummary}</span>
              </span>
              {activeDeadlineIso && (
                <span className="text-xs text-[#475569]">
                  Mốc thời gian: {formatDateTimeVi(activeDeadlineIso)}
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {contest.coreEventSlug && (
              <Link
                href={`/su-kien/${contest.coreEventSlug}`}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 text-sm font-semibold text-[#1E293B] transition-colors hover:border-[#0284C7] hover:bg-[#E0F2FE] hover:text-[#0369A1]"
              >
                <span>Xem thể lệ chi tiết</span>
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}

            <button
              type="button"
              onClick={() => void refreshWorkspace()}
              disabled={refreshing}
              aria-label="Làm mới dữ liệu cuộc thi"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm font-medium text-[#475569] hover:border-[#0284C7] hover:text-[#0284C7] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        {/* 5-Stage Progress Stepper */}
        <nav aria-label="Tiến trình cuộc thi" className="mt-6 border-t border-[#E2E8F0] pt-5">
          <ol className="grid gap-2 sm:grid-cols-5">
            {CONTEST_STEPPER_STAGES.map((stage, idx) => {
              const isCompleted = idx < currentStepIdx || contest.phase === 'published';
              const isCurrent = idx === currentStepIdx && contest.phase !== 'published';
              return (
                <li
                  key={stage.key}
                  className={`flex items-center justify-center rounded-xl border px-2 py-2.5 text-center text-xs font-semibold transition-colors sm:whitespace-nowrap ${
                    isCurrent
                      ? 'border-[#0284C7] bg-[#E0F2FE] text-[#0369A1]'
                      : isCompleted
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]'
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
        className="flex flex-wrap gap-2 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-2 shadow-sm"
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
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
                isSelected
                  ? 'bg-[var(--brand-primary)] text-white shadow-sm'
                  : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#1E293B]'
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && tab.badge > 0 && (
                <span
                  className={`inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-bold ${
                    isSelected
                      ? 'bg-[#FFFFFF] text-[#0284C7]'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Dismissible Toast Banner */}
      {toast && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-medium shadow-sm ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            )}
            <span>{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Đóng thông báo"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl hover:bg-black/5"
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

      {/* Full-Screen Accessible Lightbox Modal */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Xem phóng to ${lightbox.title}`}
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 shadow-xl sm:p-6"
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {lightbox.code && (
                  <span className="rounded-full bg-[#1E293B] px-3 py-0.5 text-xs font-bold text-white">
                    {lightbox.code}
                  </span>
                )}
                <h2 className="text-base font-bold text-[#1E293B]">{lightbox.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label="Đóng xem ảnh"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#1E293B] hover:bg-[#E0F2FE]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="aspect-square w-full overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]">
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
