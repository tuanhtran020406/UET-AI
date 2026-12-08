'use client';

import React, { useState } from 'react';
import { AlertTriangle, Lock } from 'lucide-react';
import type {
  AnonymousSubmissionDTO,
  LogoContestWorkspaceDTO,
} from '@/modules/logo-contest/types';
import {
  ApiClientError,
  SUPPLEMENT_STATUS_META,
  apiRequest,
  type NotifyFn,
} from './utils';

export function R2SupplementOpsPanel({
  ops,
  onRefresh,
  onNotify,
}: {
  ops: NonNullable<LogoContestWorkspaceDTO['ops']>;
  onRefresh: () => Promise<void>;
  onNotify: NotifyFn;
}) {
  const finalists = ops.screeningQueue.filter((s) => s.r2Status === 'finalist');
  const reserves = ops.screeningQueue.filter((s) => s.r2Status === 'reserve');

  const [reviewTargetId, setReviewTargetId] = useState<string | null>(null);
  const [reviewReason, setReviewReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [tieReserveModal, setTieReserveModal] = useState<{
    targetSubmissionId: string;
    targetCode: string;
    tiedReserves: AnonymousSubmissionDTO[];
    selectedReserveId: string;
  } | null>(null);

  async function handleRequestRevision(event: React.FormEvent, submissionId: string) {
    event.preventDefault();
    const trimmed = reviewReason.trim();
    if (trimmed.length < 5 || trimmed.length > 500) {
      onNotify('error', 'Lý do yêu cầu nộp lại phải có từ 5 đến 500 ký tự');
      return;
    }

    setBusyId(submissionId);
    try {
      await apiRequest(`/api/events/logo-contest/submissions/${submissionId}/supplement/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: trimmed }),
      });
      setReviewTargetId(null);
      setReviewReason('');
      await onRefresh();
      onNotify('success', 'Đã gửi yêu cầu nộp lại hồ sơ Vòng 2');
    } catch (error) {
      const msg =
        error instanceof ApiClientError ? error.message : 'Không thể gửi yêu cầu nộp lại';
      onNotify('error', msg);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDisqualify(
    submission: AnonymousSubmissionDTO,
    promoteSubmissionId?: string,
  ) {
    setBusyId(submission.id);
    try {
      await apiRequest(`/api/events/logo-contest/submissions/${submission.id}/disqualify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(promoteSubmissionId ? { promoteSubmissionId } : {}),
      });
      setTieReserveModal(null);
      await onRefresh();
      onNotify(
        'success',
        `Đã loại phương án quá hạn ${submission.anonymousCode ?? ''} và cập nhật danh sách Top`,
      );
    } catch (error) {
      if (
        error instanceof ApiClientError &&
        error.status === 409 &&
        error.code === 'RESERVE_TIE_SELECTION_REQUIRED'
      ) {
        const matchedCodes: string[] = error.message.match(/#\d+/g) ?? [];
        const matchedReserves =
          matchedCodes.length > 0
            ? reserves.filter((r) => r.anonymousCode && matchedCodes.includes(r.anonymousCode))
            : reserves;
        const candidates = matchedReserves.length > 0 ? matchedReserves : reserves;
        setTieReserveModal({
          targetSubmissionId: submission.id,
          targetCode: submission.anonymousCode ?? '',
          tiedReserves: candidates,
          selectedReserveId: candidates[0]?.id ?? '',
        });
        onNotify('error', error.message);
      } else {
        const msg =
          error instanceof ApiClientError ? error.message : 'Không thể loại thí sinh quá hạn';
        onNotify('error', msg);
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm sm:p-6">
      <div>
        <h2 className="text-lg font-bold text-[var(--ink-primary)]">
          Kiểm tra hồ sơ bổ sung Vòng 2 ({finalists.length} phương án)
        </h2>
        <p className="mt-1 text-xs text-[var(--ink-secondary)]">
          Kiểm tra phần mô tả ý nghĩa thiết kế của các phương án lọt Top, yêu cầu chỉnh sửa nếu
          chưa đạt hoặc loại quá hạn để đôn bài dự bị.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-semibold uppercase text-[var(--ink-secondary)]">
              <th className="px-3 py-3">Phương án</th>
              <th className="px-3 py-3">Trạng thái</th>
              <th className="px-3 py-3">Thao tác điều hành</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-hairline)]">
            {finalists.map((item) => {
              const supMeta = SUPPLEMENT_STATUS_META[item.supplementStatus];
              const isBusy = busyId === item.id;
              return (
                <tr key={item.id}>
                  <td className="whitespace-nowrap px-3 py-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={item.imageUrl}
                        alt={item.anonymousCode ?? 'Phương án Vòng 2'}
                        className="h-12 w-12 rounded-lg border border-[var(--border-hairline)] object-contain"
                      />
                      <span className="font-bold text-[var(--ink-primary)]">
                        {item.anonymousCode ?? '-'}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${supMeta.className}`}
                    >
                      {supMeta.label}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    {item.isOwnSubmission ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ink-secondary)]">
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        Bài của bạn
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setReviewTargetId(reviewTargetId === item.id ? null : item.id);
                            setReviewReason('');
                          }}
                          className="min-h-[44px] rounded-lg border border-amber-300 bg-[var(--status-warning-soft)] px-3 text-xs font-semibold text-[var(--status-warning)] hover:bg-[var(--accent-gold-soft)] disabled:opacity-60"
                        >
                          Yêu cầu nộp lại
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDisqualify(item)}
                          className="min-h-[44px] rounded-lg border border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] px-3 text-xs font-semibold text-[var(--status-danger)] hover:bg-red-100 disabled:opacity-60"
                        >
                          {isBusy ? 'Đang xử lý...' : 'Loại quá hạn & đôn bài kế tiếp'}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {reviewTargetId && (
        <form
          onSubmit={(e) => handleRequestRevision(e, reviewTargetId)}
          className="space-y-3 rounded-xl border border-[var(--status-warning)]/30 bg-[var(--status-warning-soft)] p-4"
        >
          <p className="text-xs font-bold text-[var(--status-warning)]">
            Nhập lý do yêu cầu nộp lại hồ sơ Vòng 2 (5–500 ký tự)
          </p>
          <textarea
            rows={2}
            required
            minLength={5}
            maxLength={500}
            value={reviewReason}
            onChange={(e) => setReviewReason(e.target.value)}
            placeholder="Ví dụ: Phần mô tả ý nghĩa logo còn quá sơ sài, vui lòng bổ sung chi tiết hơn."
            className="w-full rounded-xl border border-amber-300 bg-[var(--bg-surface)] p-2.5 text-sm text-[var(--ink-primary)]"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={busyId === reviewTargetId}
              className="min-h-[44px] rounded-xl bg-amber-700 px-4 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
            >
              Gửi yêu cầu
            </button>
            <button
              type="button"
              onClick={() => setReviewTargetId(null)}
              className="min-h-[44px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--ink-secondary)]"
            >
              Hủy
            </button>
          </div>
        </form>
      )}

      {tieReserveModal && (
        <div className="space-y-3 rounded-xl border-2 border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] p-4">
          <div className="flex items-start gap-2 text-rose-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-sm font-bold">
                Chọn bài dự bị đôn lên thay cho {tieReserveModal.targetCode}
              </p>
              <p className="text-xs text-rose-800">
                Có nhiều phương án dự bị đồng phiếu Vòng 1. Chọn 1 mã ẩn danh để đôn lên Top Vòng
                2:
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {tieReserveModal.tiedReserves.map((res) => (
              <label
                key={res.id}
                className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-[var(--status-danger)]/30 bg-[var(--bg-surface)] p-3"
              >
                <input
                  type="radio"
                  name="promoteReserve"
                  checked={tieReserveModal.selectedReserveId === res.id}
                  onChange={() =>
                    setTieReserveModal((prev) =>
                      prev ? { ...prev, selectedReserveId: res.id } : null,
                    )
                  }
                  className="h-4 w-4"
                />
                <img
                  src={res.imageUrl}
                  alt={res.anonymousCode ?? 'Dự bị'}
                  className="h-12 w-12 rounded-lg border border-[var(--border-hairline)] object-contain"
                />
                <div>
                  <p className="text-sm font-bold text-[var(--ink-primary)]">
                    {res.anonymousCode ?? 'Dự bị'}
                  </p>
                  {res.isOwnSubmission && (
                    <p className="text-xs font-semibold text-[var(--status-danger)]">Bài của bạn</p>
                  )}
                </div>
              </label>
            ))}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              disabled={!tieReserveModal.selectedReserveId || busyId !== null}
              onClick={() => {
                const target = finalists.find((f) => f.id === tieReserveModal.targetSubmissionId);
                if (target) {
                  void handleDisqualify(target, tieReserveModal.selectedReserveId);
                }
              }}
              className="min-h-[44px] rounded-xl bg-rose-700 px-4 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-60"
            >
              Xác nhận loại & đôn phương án đã chọn
            </button>
            <button
              type="button"
              onClick={() => setTieReserveModal(null)}
              className="min-h-[44px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--ink-secondary)]"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
