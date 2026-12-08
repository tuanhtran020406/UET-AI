'use client';

import React, { useState } from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import {
  DEFAULT_CONTEST_SLUG,
  type LogoContestWorkspaceDTO,
} from '@/modules/logo-contest/types';
import {
  ApiClientError,
  PHASE_META,
  apiRequest,
  localDatetimeInputToIso,
  type NotifyFn,
} from './utils';

export function PhaseAdvanceCard({
  contest,
  ops,
  onRefresh,
  onNotify,
}: {
  contest: LogoContestWorkspaceDTO['contest'];
  ops: NonNullable<LogoContestWorkspaceDTO['ops']>;
  onRefresh: () => Promise<void>;
  onNotify: NotifyFn;
}) {
  const [confirmPendingSkip, setConfirmPendingSkip] = useState(false);
  const [nextDeadlineLocal, setNextDeadlineLocal] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [busy, setBusy] = useState(false);

  const phase = contest.phase;
  const hasTieAtFirst =
    ops.r2LockedStandings.filter((s) => s.isTiebreakCandidate).length > 1;

  const transitionLabelMap: Record<string, string> = {
    draft: 'Mở cổng nhận bài Vòng 1',
    r1_submission: 'Chốt sơ loại & Mở bình chọn Vòng 1',
    r1_voting: 'Chốt Vòng 1 & Tính Top vào Vòng 2',
    r2_supplement: 'Mở Chung kết & Chấm điểm Vòng 2',
    r2_voting: 'Khóa sổ & Tổng hợp điểm Vòng 2',
    r2_locked: hasTieAtFirst
      ? 'Kích hoạt Vòng phụ Tie-break 24 giờ'
      : 'Công bố kết quả chính thức',
    final_tiebreak: 'Công bố kết quả chính thức',
  };

  const actionLabel = transitionLabelMap[phase];

  async function executeAdvance() {
    setBusy(true);
    try {
      await apiRequest('/api/events/logo-contest/phase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'advance_phase',
          ...(phase === 'r1_submission' ? { confirmPendingSkip } : {}),
          ...(nextDeadlineLocal.trim()
            ? { phaseDeadlineAt: localDatetimeInputToIso(nextDeadlineLocal) }
            : {}),
        }),
      });
      setConfirming(false);
      setNextDeadlineLocal('');
      setConfirmPendingSkip(false);
      await onRefresh();
      onNotify('success', 'Đã chuyển giai đoạn cuộc thi thành công');
    } catch (error) {
      const msg =
        error instanceof ApiClientError ? error.message : 'Không thể chuyển giai đoạn';
      onNotify('error', msg);
    } finally {
      setBusy(false);
    }
  }

  async function executeArchiveAndStartNew() {
    setBusy(true);
    try {
      await apiRequest('/api/events/logo-contest/phase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'archive_and_start_new' }),
      });
      setConfirmArchive(false);
      await onRefresh();
      onNotify(
        'success',
        'Đã lưu trữ mùa giải cũ vào mục Sự kiện nội bộ (/su-kien?visibility=internal) và mở mùa Cuộc thi Logo mới ở trạng thái Chuẩn bị',
      );
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : 'Không thể lưu trữ mùa cũ và mở mùa mới';
      onNotify('error', msg);
    } finally {
      setBusy(false);
    }
  }

  const canArchiveAndStartNew =
    phase === 'published' &&
    contest.slug === DEFAULT_CONTEST_SLUG &&
    Boolean(contest.winnerSubmissionId);

  return (
    <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-bold text-[var(--ink-primary)]">Điều phối giai đoạn (Một chiều)</h2>
      <p className="mt-1 text-sm text-[var(--ink-secondary)]">
        Trạng thái hiện tại:{' '}
        <span className="font-semibold text-[var(--brand-primary-ink)]">{PHASE_META[phase].label}</span>
      </p>

      {phase === 'r1_submission' && (
        <div className="mt-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3.5 text-sm text-[var(--ink-secondary)]">
          <p>
            Bài đã duyệt: <strong className="text-[var(--ink-primary)]">{ops.approvedCount}</strong> • Chờ
            duyệt: <strong className="text-[var(--ink-primary)]">{ops.pendingScreeningCount}</strong>
          </p>
          {ops.pendingScreeningCount > 0 && (
            <label className="mt-2.5 flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--status-warning)]">
              <input
                type="checkbox"
                checked={confirmPendingSkip}
                onChange={(e) => setConfirmPendingSkip(e.target.checked)}
                className="h-4 w-4 rounded border-amber-400"
              />
              <span>
                Xác nhận bỏ qua {ops.pendingScreeningCount} bài đang chờ duyệt khi mở bình chọn
                Vòng 1
              </span>
            </label>
          )}
        </div>
      )}

      {phase === 'r1_tiebreak' && (
        <p className="mt-3 rounded-xl border border-[var(--status-warning)]/30 bg-[var(--status-warning-soft)] p-3.5 text-sm text-[var(--status-warning)]">
          Vui lòng hoàn tất phân xử các phương án đồng phiếu ranh giới ở khung bên dưới để hệ
          thống tự động chuyển sang giai đoạn Bổ sung mô tả logo Vòng 2.
        </p>
      )}

      {phase === 'published' && (
        <div className="mt-3 space-y-3 rounded-xl border border-indigo-200 bg-indigo-50 p-3.5 text-sm text-indigo-900">
          <p>
            Cuộc thi đã hoàn tất toàn bộ quy trình và đóng băng bảng kết quả lưu trữ.
          </p>
          {canArchiveAndStartNew &&
            (!confirmArchive ? (
              <button
                type="button"
                onClick={() => setConfirmArchive(true)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Lưu trữ mùa cũ &amp; Mở mùa mới</span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--status-warning)]/30 bg-[var(--status-warning-soft)] p-3">
                <span className="text-sm font-semibold text-[var(--status-warning)]">
                  Xác nhận lưu trữ kết quả mùa này sang lịch sử và mở mùa mới trống từ đầu?
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={executeArchiveAndStartNew}
                  className="min-h-[44px] rounded-xl bg-amber-700 px-4 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
                >
                  {busy ? 'Đang xử lý...' : 'Xác nhận mở mùa mới'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmArchive(false)}
                  className="min-h-[44px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--ink-secondary)]"
                >
                  Hủy
                </button>
              </div>
            ))}
        </div>
      )}

      {actionLabel && (
        <div className="mt-4 space-y-3">
          {phase !== 'r2_locked' && phase !== 'final_tiebreak' && (
            <div className="max-w-xs">
              <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                Hạn chót cho giai đoạn tiếp theo (tuỳ chọn)
              </label>
              <input
                type="datetime-local"
                value={nextDeadlineLocal}
                onChange={(e) => setNextDeadlineLocal(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--ink-primary)]"
              />
            </div>
          )}

          {!confirming ? (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)]"
            >
              <span>{actionLabel}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--status-warning)]/30 bg-[var(--status-warning-soft)] p-3.5">
              <span className="text-sm font-semibold text-[var(--status-warning)]">
                Xác nhận thực hiện: “{actionLabel}”? (Không thể hoàn tác)
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={executeAdvance}
                className="min-h-[44px] rounded-xl bg-amber-700 px-4 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
              >
                {busy ? 'Đang xử lý...' : 'Xác nhận chuyển'}
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="min-h-[44px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--ink-secondary)]"
              >
                Hủy
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
