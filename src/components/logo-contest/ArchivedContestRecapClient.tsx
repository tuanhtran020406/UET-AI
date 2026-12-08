'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Calendar, Lock, Trophy, X } from 'lucide-react';
import type {
  LogoContestWorkspaceDTO,
  PublishedSubmissionDTO,
} from '@/modules/logo-contest/types';
import { PublishedStandingsView } from './PublishedStandingsView';
import { formatDateTimeVi, type LightboxImageState } from './utils';

type StageBackdrop = 'light' | 'dark' | 'checker';

const STAGE_BACKDROP_OPTIONS: ReadonlyArray<{ key: StageBackdrop; label: string }> = [
  { key: 'light', label: 'Nền sáng' },
  { key: 'dark', label: 'Nền tối' },
  { key: 'checker', label: 'Ô bàn cờ' },
];

/**
 * Read-only archived summary page for completed Logo Contest seasons opened from Sự kiện nội bộ.
 */
export function ArchivedContestRecapClient({
  workspace,
}: {
  workspace: LogoContestWorkspaceDTO;
}) {
  const { contest, viewer, gallerySubmissions } = workspace;
  const publishedList = gallerySubmissions as PublishedSubmissionDTO[];
  const [lightbox, setLightbox] = useState<LightboxImageState | null>(null);
  const [stageBackdrop, setStageBackdrop] = useState<StageBackdrop>('light');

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

  const backdropClass =
    stageBackdrop === 'dark'
      ? 'artwork-stage-dark'
      : stageBackdrop === 'checker'
        ? 'artwork-stage-checker'
        : 'artwork-stage-light';

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <div>
        <Link
          href="/su-kien?visibility=internal"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--brand-teal)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Quay lại Sự kiện nội bộ</span>
        </Link>
      </div>

      <section className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-7">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--status-warning)]/30 bg-[var(--status-warning-soft)] px-3 py-1 text-[var(--status-warning)]">
              <Lock className="h-3 w-3" aria-hidden="true" />
              <span>Sự kiện nội bộ</span>
            </span>
            <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1 text-[var(--ink-secondary)]">
              Đã kết thúc
            </span>
            {contest.publishedAt && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-gold)]/30 bg-[var(--accent-gold-soft)] px-3 py-1 font-mono text-[var(--accent-gold-ink)]">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Chốt Quán quân: {formatDateTimeVi(contest.publishedAt)}</span>
              </span>
            )}
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
            {contest.title}
          </h1>

          {contest.description && (
            <p className="max-w-3xl text-sm leading-relaxed text-[var(--ink-secondary)] sm:text-base">
              {contest.description}
            </p>
          )}

          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-gold-ink)]">
            <Trophy className="h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
            <span>{contest.prizeSummary}</span>
          </p>
        </div>
      </section>

      <PublishedStandingsView
        contest={contest}
        viewer={viewer}
        publishedList={publishedList}
        finalistsOnly={true}
        onOpenLightbox={setLightbox}
      />

      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Xem phóng to ${lightbox.title || 'logo'}`}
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
                alt={lightbox.title || 'Logo dự thi'}
                className="h-full w-full object-contain p-4"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
