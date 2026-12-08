'use client';

import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Lock,
  ShieldCheck,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import {
  SCREENING_HARD_RULES,
  type AnonymousSubmissionDTO,
  type ContestPhase,
} from '@/modules/logo-contest/types';
import {
  ApiClientError,
  SCREENING_STATUS_META,
  apiRequest,
  type LightboxImageState,
  type NotifyFn,
} from './utils';

type ScreeningTabProps = {
  phase: ContestPhase;
  screeningQueue: AnonymousSubmissionDTO[];
  onRefresh: () => Promise<void>;
  onOpenLightbox: (image: LightboxImageState) => void;
  onNotify: NotifyFn;
};

function ScreeningRowCard({
  submission,
  indexLabel,
  phase,
  onRefresh,
  onOpenLightbox,
  onNotify,
}: {
  submission: AnonymousSubmissionDTO;
  indexLabel: string;
  phase: ContestPhase;
  onRefresh: () => Promise<void>;
  onOpenLightbox: (image: LightboxImageState) => void;
  onNotify: NotifyFn;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [rejectionReason, setRejectionReason] = useState(submission.rejectionReason ?? '');
  const [busy, setBusy] = useState(false);

  const statusMeta = SCREENING_STATUS_META[submission.screeningStatus];
  const canScreen = phase === 'r1_submission' && !submission.isOwnSubmission;

  async function handleApprove() {
    setBusy(true);
    try {
      await apiRequest(`/api/events/logo-contest/submissions/${submission.id}/screen`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'approved' }),
      });
      await onRefresh();
      onNotify('success', `Đã duyệt phương án ${indexLabel}`);
    } catch (error) {
      const msg = error instanceof ApiClientError ? error.message : 'Không thể duyệt sơ loại';
      onNotify('error', msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleRejectSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = rejectionReason.trim();
    if (trimmed.length < 5 || trimmed.length > 500) {
      onNotify('error', 'Lý do từ chối bắt buộc có từ 5 đến 500 ký tự');
      return;
    }

    setBusy(true);
    try {
      await apiRequest(`/api/events/logo-contest/submissions/${submission.id}/screen`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision: 'rejected',
          rejectionReason: trimmed,
        }),
      });
      setRejecting(false);
      await onRefresh();
      onNotify('success', `Đã từ chối phương án ${indexLabel}`);
    } catch (error) {
      const msg = error instanceof ApiClientError ? error.message : 'Không thể từ chối bài dự thi';
      onNotify('error', msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-sm sm:p-5">
      <div className="grid gap-4 md:grid-cols-[180px_1fr]">
        <div className="relative aspect-square overflow-hidden rounded-[8px] border border-[var(--border-hairline)] artwork-stage-light">
          <img
            src={submission.imageUrl}
            alt={`Phương án ${indexLabel}`}
            className="h-full w-full object-contain p-2.5"
          />
          <span className="absolute left-2.5 top-2.5 rounded-full bg-[var(--brand-primary)]/90 px-2.5 py-0.5 text-xs font-bold text-white">
            {indexLabel}
          </span>
          <button
            type="button"
            onClick={() =>
              onOpenLightbox({
                imageUrl: submission.imageUrl,
                title: `Phương án ${indexLabel}`,
                code: null,
              })
            }
            aria-label={`Phóng to ${indexLabel}`}
            className="absolute bottom-2.5 right-2.5 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 text-[var(--ink-primary)] shadow-sm hover:bg-[var(--brand-primary-soft)]"
          >
            <ZoomIn className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[var(--ink-primary)]">Phương án {indexLabel}</h3>
                <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                  Kích thước: {submission.imageWidth}×{submission.imageHeight}px
                </p>
              </div>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${statusMeta.className}`}
              >
                {statusMeta.label}
              </span>
            </div>

            {submission.screeningStatus === 'rejected' && submission.rejectionReason && (
              <div className="mt-3 rounded-xl border border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] p-3 text-xs text-[var(--status-danger)]">
                <span className="font-semibold">Lý do từ chối: </span>
                {submission.rejectionReason}
              </div>
            )}
          </div>

          {submission.isOwnSubmission ? (
            <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--brand-primary-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--brand-primary-ink)]">
              <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Bài của bạn — thành viên BCN khác sẽ duyệt</span>
            </div>
          ) : phase === 'r1_submission' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!canScreen || busy}
                  onClick={handleApprove}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>{busy ? 'Đang xử lý...' : 'Duyệt hợp lệ'}</span>
                </button>
                <button
                  type="button"
                  disabled={!canScreen || busy}
                  onClick={() => setRejecting((prev) => !prev)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--status-danger)]/30 bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--status-danger)] transition-colors hover:bg-[var(--status-danger-soft)] disabled:opacity-60"
                >
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  <span>{rejecting ? 'Đóng' : 'Từ chối'}</span>
                </button>
              </div>

              {rejecting && (
                <form
                  onSubmit={handleRejectSubmit}
                  className="space-y-2.5 rounded-xl border border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)]/60 p-3.5"
                >
                  <label className="block text-xs font-semibold text-[var(--status-danger)]">
                    Lý do từ chối theo 5 tiêu chí cứng (5–500 ký tự)
                  </label>
                  <textarea
                    rows={2}
                    required
                    minLength={5}
                    maxLength={500}
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="Ví dụ: Logo còn dính watermark ở góc phải, vui lòng xử lý và nộp lại."
                    className="w-full rounded-xl border border-[var(--status-danger)]/30 bg-[var(--bg-surface)] p-2.5 text-sm text-[var(--ink-primary)] focus:border-red-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex min-h-[44px] items-center rounded-xl bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                  >
                    {busy ? 'Đang gửi...' : 'Xác nhận từ chối'}
                  </button>
                </form>
              )}
            </div>
          ) : (
            <p className="text-xs text-[var(--ink-secondary)]">
              Chức năng duyệt sơ loại chỉ hoạt động trong giai đoạn Vòng 1: Nộp & Sơ loại.
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

/**
 * Anonymous preliminary screening dashboard for BCN & Admin.
 */
export function ScreeningTab({
  phase,
  screeningQueue,
  onRefresh,
  onOpenLightbox,
  onNotify,
}: ScreeningTabProps) {
  const [rulesExpanded, setRulesExpanded] = useState(true);

  const pendingList = screeningQueue.filter((s) => s.screeningStatus === 'pending');
  const reviewedList = screeningQueue.filter((s) => s.screeningStatus !== 'pending');

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 shadow-sm">
        <button
          type="button"
          onClick={() => setRulesExpanded((prev) => !prev)}
          className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left"
        >
          <span className="inline-flex items-center gap-2 text-sm font-bold text-[var(--brand-primary-ink)]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            5 tiêu chí cứng duyệt sơ loại (Chế độ ẩn danh)
          </span>
          {rulesExpanded ? (
            <ChevronUp className="h-4 w-4 text-[var(--ink-secondary)]" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[var(--ink-secondary)]" aria-hidden="true" />
          )}
        </button>

        {rulesExpanded && (
          <ol className="mt-2.5 list-decimal space-y-1 border-t border-[var(--border-hairline)] pt-2.5 pl-5 text-xs text-[var(--ink-secondary)] sm:text-sm">
            {SCREENING_HARD_RULES.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ol>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[var(--ink-primary)]">
            Hàng chờ duyệt sơ loại ({pendingList.length})
          </h2>
        </div>

        {pendingList.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-center text-sm text-[var(--ink-secondary)]">
            Hiện không có bài dự thi nào đang chờ duyệt.
          </div>
        ) : (
          <div className="space-y-4">
            {pendingList.map((item, idx) => (
              <ScreeningRowCard
                key={item.id}
                submission={item}
                indexLabel={item.anonymousCode ?? `Hồ sơ #${idx + 1}`}
                phase={phase}
                onRefresh={onRefresh}
                onOpenLightbox={onOpenLightbox}
                onNotify={onNotify}
              />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-bold text-[var(--ink-primary)]">
          Đã xử lý ({reviewedList.length})
        </h2>

        {reviewedList.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-center text-sm text-[var(--ink-secondary)]">
            Chưa có bài dự thi nào được duyệt hoặc từ chối.
          </div>
        ) : (
          <div className="space-y-4">
            {reviewedList.map((item, idx) => (
              <ScreeningRowCard
                key={item.id}
                submission={item}
                indexLabel={item.anonymousCode ?? `Đã xử lý #${idx + 1}`}
                phase={phase}
                onRefresh={onRefresh}
                onOpenLightbox={onOpenLightbox}
                onNotify={onNotify}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
