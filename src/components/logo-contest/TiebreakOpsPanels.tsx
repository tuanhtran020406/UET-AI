'use client';

import React, { useState } from 'react';
import { Clock, ShieldAlert } from 'lucide-react';
import type { LogoContestWorkspaceDTO } from '@/modules/logo-contest/types';
import {
  ApiClientError,
  apiRequest,
  formatCountdownText,
  formatDateTimeVi,
  type NotifyFn,
} from './utils';

export function R1TiebreakPanel({
  ops,
  onRefresh,
  onNotify,
}: {
  ops: NonNullable<LogoContestWorkspaceDTO['ops']>;
  onRefresh: () => Promise<void>;
  onNotify: NotifyFn;
}) {
  const tiedEntries = ops.screeningQueue.filter((s) => s.r2Status === 'cutoff_tied');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const requiredSlots = ops.tiebreakCutoffRemainingSlots;

  function toggleSelection(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleResolve(event: React.FormEvent) {
    event.preventDefault();
    if (selectedIds.length !== requiredSlots) {
      onNotify('error', `Vui lòng chọn đúng ${requiredSlots} phương án để đi tiếp vào Vòng 2`);
      return;
    }

    setBusy(true);
    try {
      await apiRequest('/api/events/logo-contest/phase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'resolve_r1_tiebreak',
          selectedSubmissionIds: selectedIds,
        }),
      });
      await onRefresh();
      onNotify('success', 'Đã phân xử đồng hạng Vòng 1 và mở giai đoạn Bổ sung mô tả logo');
    } catch (error) {
      const msg =
        error instanceof ApiClientError ? error.message : 'Không thể phân xử đồng hạng Vòng 1';
      onNotify('error', msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-[var(--status-warning)]/30 bg-[var(--bg-surface)] p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-bold text-[var(--status-warning)]">
        Phân xử đồng phiếu ranh giới Vòng 1 (Chọn đúng {requiredSlots} suất)
      </h2>
      <p className="mt-1 text-sm text-[var(--ink-secondary)]">
        Đã chọn {selectedIds.length}/{requiredSlots} phương án ẩn danh. Các phương án còn lại sẽ
        vào danh sách dự bị.
      </p>

      <form onSubmit={handleResolve} className="mt-4 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tiedEntries.map((item) => {
            const checked = selectedIds.includes(item.id);
            return (
              <label
                key={item.id}
                className={`flex cursor-pointer flex-col overflow-hidden rounded-2xl border-2 p-3 transition-colors ${
                  checked
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]/40'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="relative aspect-square rounded-[8px] border border-[var(--border-hairline)] artwork-stage-light">
                  <img
                    src={item.imageUrl}
                    alt={item.anonymousCode ?? 'Logo dự thi'}
                    className="h-full w-full object-contain p-2"
                  />
                  <span className="absolute left-2 top-2 rounded-full bg-[var(--brand-primary)]/90 px-2.5 py-0.5 text-xs font-bold text-white">
                    {item.anonymousCode}
                  </span>
                </div>
                <div className="mt-3 flex min-h-[44px] items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[var(--ink-primary)]">
                    {item.anonymousCode ?? 'Phương án'}
                  </span>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={item.isOwnSubmission}
                    onChange={() => toggleSelection(item.id)}
                    className="h-5 w-5 rounded border-[var(--border-hairline)]"
                  />
                </div>
                {item.isOwnSubmission && (
                  <span className="mt-1 text-xs font-semibold text-[var(--status-danger)]">
                    Có bài của bạn trong nhóm đồng hạng
                  </span>
                )}
              </label>
            );
          })}
        </div>

        <button
          type="submit"
          disabled={busy || selectedIds.length !== requiredSlots}
          className="inline-flex min-h-[44px] items-center rounded-xl bg-amber-700 px-5 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
        >
          {busy ? 'Đang lưu phân xử...' : 'Xác nhận danh sách vào Vòng 2'}
        </button>
      </form>
    </section>
  );
}

export function FinalTiebreakOpsPanel({
  contest,
  ops,
  nowMs,
  onRefresh,
  onNotify,
}: {
  contest: LogoContestWorkspaceDTO['contest'];
  ops: NonNullable<LogoContestWorkspaceDTO['ops']>;
  nowMs: number | null;
  onRefresh: () => Promise<void>;
  onNotify: NotifyFn;
}) {
  const candidates = ops.r2LockedStandings.filter((s) => s.isTiebreakCandidate);
  const [confirmEarlyClose, setConfirmEarlyClose] = useState(false);
  const [winnerSubmissionId, setWinnerSubmissionId] = useState(candidates[0]?.submissionId ?? '');
  const [resolutionReason, setResolutionReason] = useState('');
  const [busy, setBusy] = useState(false);

  const countdown = formatCountdownText(contest.tiebreakEndsAt, nowMs);

  async function runPhaseAction(payload: Record<string, unknown>, successMessage: string) {
    setBusy(true);
    try {
      await apiRequest('/api/events/logo-contest/phase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      setConfirmEarlyClose(false);
      await onRefresh();
      onNotify('success', successMessage);
    } catch (error) {
      const msg = error instanceof ApiClientError ? error.message : 'Thao tác thất bại';
      onNotify('error', msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleManualResolve(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = resolutionReason.trim();
    if (!winnerSubmissionId) {
      onNotify('error', 'Vui lòng chọn phương án Quán quân');
      return;
    }
    if (trimmed.length < 10 || trimmed.length > 500) {
      onNotify('error', 'Lý do phân xử phải có từ 10 đến 500 ký tự');
      return;
    }

    await runPhaseAction(
      {
        action: 'resolve_final_tiebreak',
        winnerSubmissionId,
        resolutionReason: trimmed,
      },
      'Đã phân xử Quán quân và công bố kết quả chính thức',
    );
  }

  return (
    <section className="space-y-5 rounded-2xl border border-[var(--status-danger)]/30 bg-[var(--bg-surface)] p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-rose-900">Điều hành Vòng phụ Tie-break 24h</h2>
          <p className="text-xs text-[var(--ink-secondary)]">
            Hết hạn lúc: {formatDateTimeVi(contest.tiebreakEndsAt) || 'Chưa xác định'}
          </p>
        </div>
        {countdown && (
          <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] px-3.5 text-sm font-bold text-[var(--status-danger)]">
            <Clock className="h-4 w-4" aria-hidden="true" />
            {countdown.text}
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            runPhaseAction({ action: 'extend_tiebreak' }, 'Đã gia hạn thêm 24 giờ Tie-break')
          }
          className="min-h-[44px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--ink-primary)] hover:border-[var(--brand-primary)] hover:bg-[var(--brand-primary-soft)] disabled:opacity-60"
        >
          Gia hạn thêm 24 giờ
        </button>

        {!confirmEarlyClose ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirmEarlyClose(true)}
            className="min-h-[44px] rounded-xl border border-amber-300 bg-[var(--status-warning-soft)] px-4 text-sm font-semibold text-[var(--status-warning)] hover:bg-[var(--accent-gold-soft)] disabled:opacity-60"
          >
            Đóng sớm Tie-break
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-[var(--status-warning-soft)] px-3 py-2">
            <span className="text-xs font-semibold text-[var(--status-warning)]">
              Xác nhận đóng sớm ngay bây giờ?
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runPhaseAction(
                  { action: 'close_tiebreak_early', confirmEarlyClose: true },
                  'Đã đóng sớm phiên bình chọn Tie-break',
                )
              }
              className="min-h-[44px] rounded-lg bg-amber-700 px-3 text-xs font-semibold text-white"
            >
              Đồng ý đóng
            </button>
            <button
              type="button"
              onClick={() => setConfirmEarlyClose(false)}
              className="min-h-[44px] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink-secondary)]"
            >
              Hủy
            </button>
          </div>
        )}
      </div>

      <form
        onSubmit={handleManualResolve}
        className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4"
      >
        <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink-primary)]">
          <ShieldAlert className="h-4 w-4 text-[var(--status-danger)]" aria-hidden="true" />
          <span>Phân xử Quán quân thủ công (Khi hết hạn vẫn hòa phiếu)</span>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--ink-primary)]">
            Chọn phương án thắng cuộc trong nhóm đồng hạng
          </label>
          <select
            value={winnerSubmissionId}
            onChange={(e) => setWinnerSubmissionId(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--ink-primary)]"
          >
            {candidates.map((c) => (
              <option key={c.submissionId} value={c.submissionId}>
                {c.anonymousCode ?? ''} (Tổng V2: {c.r2TotalScore.toFixed(2)})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--ink-primary)]">
            Lý do phân xử công khai (10–500 ký tự)
          </label>
          <textarea
            rows={2}
            required
            minLength={10}
            maxLength={500}
            value={resolutionReason}
            onChange={(e) => setResolutionReason(e.target.value)}
            placeholder="Ghi rõ cơ sở quyết định của Ban Chủ nhiệm để hiển thị minh bạch trên trang công bố..."
            className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5 text-sm text-[var(--ink-primary)]"
          />
        </div>

        <button
          type="submit"
          disabled={busy || candidates.length === 0}
          className="inline-flex min-h-[44px] items-center rounded-xl bg-rose-700 px-5 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
        >
          {busy ? 'Đang xử lý...' : 'Phân xử Quán quân & Công bố'}
        </button>
      </form>
    </section>
  );
}
