'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Download,
  History,
  Lock,
  Settings,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type {
  AnonymousSubmissionDTO,
  LogoContestWorkspaceDTO,
} from '@/modules/logo-contest/types';
import {
  ApiClientError,
  PHASE_META,
  SUPPLEMENT_STATUS_META,
  apiRequest,
  formatCountdownText,
  formatDateTimeVi,
  getSvgDownloadUrl,
  localDatetimeInputToIso,
  toLocalDatetimeInputValue,
  type NotifyFn,
} from './utils';

type OperationsTabProps = {
  workspace: LogoContestWorkspaceDTO;
  nowMs: number | null;
  onRefresh: () => Promise<void>;
  onNotify: NotifyFn;
};

function ConfigFormPanel({
  contest,
  onRefresh,
  onNotify,
}: {
  contest: LogoContestWorkspaceDTO['contest'];
  onRefresh: () => Promise<void>;
  onNotify: NotifyFn;
}) {
  const isPublished = contest.phase === 'published';
  const [title, setTitle] = useState(contest.title);
  const [description, setDescription] = useState(contest.description);
  const [coreEventSlug, setCoreEventSlug] = useState(contest.coreEventSlug ?? '');
  const [prizeSummary, setPrizeSummary] = useState(contest.prizeSummary);
  const [deadlineLocal, setDeadlineLocal] = useState(
    toLocalDatetimeInputValue(contest.phaseDeadlineAt),
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setTitle(contest.title);
    setDescription(contest.description);
    setCoreEventSlug(contest.coreEventSlug ?? '');
    setPrizeSummary(contest.prizeSummary);
    setDeadlineLocal(toLocalDatetimeInputValue(contest.phaseDeadlineAt));
  }, [
    contest.title,
    contest.description,
    contest.coreEventSlug,
    contest.prizeSummary,
    contest.phaseDeadlineAt,
  ]);

  async function handleSaveConfig(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/events/logo-contest', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          coreEventSlug: coreEventSlug.trim() || null,
          prizeSummary: prizeSummary.trim(),
          phaseDeadlineAt: localDatetimeInputToIso(deadlineLocal),
        }),
      });
      await onRefresh();
      onNotify('success', 'Đã cập nhật cấu hình cuộc thi');
    } catch (error) {
      const msg = error instanceof ApiClientError ? error.message : 'Không thể lưu cấu hình';
      onNotify('error', msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-sm sm:p-6">
      <div className="flex items-center gap-2">
        <Settings className="h-5 w-5 text-[#0284C7]" aria-hidden="true" />
        <h2 className="text-lg font-bold text-[#1E293B]">Cấu hình cuộc thi</h2>
      </div>
      {isPublished && (
        <p className="mt-1 text-xs font-medium text-amber-700">
          Cuộc thi đã công bố kết quả chính thức — không thể chỉnh sửa cấu hình.
        </p>
      )}

      <form onSubmit={handleSaveConfig} className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-semibold text-[#1E293B]">
            Tiêu đề cuộc thi
          </label>
          <input
            type="text"
            required
            disabled={isPublished}
            minLength={3}
            maxLength={150}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3 text-sm text-[#1E293B] disabled:bg-[#F8FAFC] disabled:text-[#475569]"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-semibold text-[#1E293B]">Mô tả ngắn</label>
          <textarea
            rows={2}
            disabled={isPublished}
            maxLength={2000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-3 text-sm text-[#1E293B] disabled:bg-[#F8FAFC] disabled:text-[#475569]"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[#1E293B]">
            Slug sự kiện Core (liên kết thể lệ)
          </label>
          <input
            type="text"
            disabled={isPublished}
            value={coreEventSlug}
            onChange={(e) => setCoreEventSlug(e.target.value)}
            placeholder="logo-contest-2026"
            className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3 text-sm text-[#1E293B] disabled:bg-[#F8FAFC] disabled:text-[#475569]"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[#1E293B]">
            Hạn chót giai đoạn hiện tại
          </label>
          <input
            type="datetime-local"
            disabled={isPublished}
            value={deadlineLocal}
            onChange={(e) => setDeadlineLocal(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3 text-sm text-[#1E293B] disabled:bg-[#F8FAFC] disabled:text-[#475569]"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-semibold text-[#1E293B]">
            Tóm tắt giải thưởng
          </label>
          <input
            type="text"
            required
            disabled={isPublished}
            minLength={3}
            maxLength={300}
            value={prizeSummary}
            onChange={(e) => setPrizeSummary(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3 text-sm text-[#1E293B] disabled:bg-[#F8FAFC] disabled:text-[#475569]"
          />
        </div>

        {!isPublished && (
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[44px] items-center rounded-xl bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
            >
              {saving ? 'Đang lưu...' : 'Lưu cấu hình'}
            </button>
          </div>
        )}
      </form>
    </section>
  );
}

function PhaseAdvanceCard({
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

  return (
    <section className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-bold text-[#1E293B]">Điều phối giai đoạn (Một chiều)</h2>
      <p className="mt-1 text-sm text-[#475569]">
        Trạng thái hiện tại:{' '}
        <span className="font-semibold text-[#0369A1]">{PHASE_META[phase].label}</span>
      </p>

      {phase === 'r1_submission' && (
        <div className="mt-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-sm text-[#475569]">
          <p>
            Bài đã duyệt: <strong className="text-[#1E293B]">{ops.approvedCount}</strong> • Chờ
            duyệt: <strong className="text-[#1E293B]">{ops.pendingScreeningCount}</strong>
          </p>
          {ops.pendingScreeningCount > 0 && (
            <label className="mt-2.5 flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-semibold text-amber-800">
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
        <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
          Vui lòng hoàn tất phân xử các phương án đồng phiếu ranh giới ở khung bên dưới để hệ
          thống tự động chuyển sang giai đoạn Bổ sung SVG Vòng 2.
        </p>
      )}

      {phase === 'published' && (
        <p className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50 p-3.5 text-sm text-indigo-900">
          Cuộc thi đã hoàn tất toàn bộ quy trình và đóng băng bảng kết quả lưu trữ.
        </p>
      )}

      {actionLabel && (
        <div className="mt-4 space-y-3">
          {phase !== 'r2_locked' && phase !== 'final_tiebreak' && (
            <div className="max-w-xs">
              <label className="mb-1 block text-xs font-medium text-[#475569]">
                Hạn chót cho giai đoạn tiếp theo (tuỳ chọn)
              </label>
              <input
                type="datetime-local"
                value={nextDeadlineLocal}
                onChange={(e) => setNextDeadlineLocal(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3 text-sm text-[#1E293B]"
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
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5">
              <span className="text-sm font-semibold text-amber-900">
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
                className="min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 text-sm font-semibold text-[#475569]"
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

function R1TiebreakPanel({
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
      onNotify('success', 'Đã phân xử đồng hạng Vòng 1 và mở giai đoạn Bổ sung SVG');
    } catch (error) {
      const msg =
        error instanceof ApiClientError ? error.message : 'Không thể phân xử đồng hạng Vòng 1';
      onNotify('error', msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-amber-200 bg-[#FFFFFF] p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-bold text-amber-900">
        Phân xử đồng phiếu ranh giới Vòng 1 (Chọn đúng {requiredSlots} suất)
      </h2>
      <p className="mt-1 text-sm text-[#475569]">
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
                    ? 'border-[#0284C7] bg-[#E0F2FE]/40'
                    : 'border-[#E2E8F0] bg-[#FFFFFF] hover:border-[#BAE6FD]'
                }`}
              >
                <div className="relative aspect-square rounded-xl bg-[#F8FAFC]">
                  <img
                    src={item.imageUrl}
                    alt={`${item.anonymousCode ?? ''} - ${item.title}`}
                    className="h-full w-full object-contain p-2"
                  />
                  <span className="absolute left-2 top-2 rounded-full bg-[#1E293B]/90 px-2.5 py-0.5 text-xs font-bold text-white">
                    {item.anonymousCode}
                  </span>
                </div>
                <div className="mt-3 flex min-h-[44px] items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#1E293B]">{item.title}</span>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={item.isOwnSubmission}
                    onChange={() => toggleSelection(item.id)}
                    className="h-5 w-5 rounded border-[#E2E8F0]"
                  />
                </div>
                {item.isOwnSubmission && (
                  <span className="mt-1 text-xs font-semibold text-rose-700">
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

function R2SupplementOpsPanel({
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
    <section className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-sm sm:p-6">
      <div>
        <h2 className="text-lg font-bold text-[#1E293B]">
          Kiểm tra hồ sơ bổ sung Vòng 2 ({finalists.length} phương án)
        </h2>
        <p className="mt-1 text-xs text-[#475569]">
          Tải file SVG để kiểm tra vector sạch, yêu cầu nộp lại nếu chưa đạt hoặc loại quá hạn để
          đôn bài dự bị.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold uppercase text-[#475569]">
              <th className="px-3 py-3">Mã</th>
              <th className="px-3 py-3">Tên phương án</th>
              <th className="px-3 py-3">Trạng thái</th>
              <th className="px-3 py-3">Tệp SVG</th>
              <th className="px-3 py-3">Thao tác điều hành</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {finalists.map((item) => {
              const supMeta = SUPPLEMENT_STATUS_META[item.supplementStatus];
              const isBusy = busyId === item.id;
              return (
                <tr key={item.id}>
                  <td className="whitespace-nowrap px-3 py-3 font-bold text-[#1E293B]">
                    {item.anonymousCode ?? '-'}
                  </td>
                  <td className="px-3 py-3 font-medium text-[#1E293B]">{item.title}</td>
                  <td className="px-3 py-3">
                    <span
                      className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${supMeta.className}`}
                    >
                      {supMeta.label}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    {item.hasSvg ? (
                      <a
                        href={getSvgDownloadUrl(item.id)}
                        download
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-3 text-xs font-semibold text-[#0284C7] hover:bg-[#E0F2FE]"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Tải .svg</span>
                      </a>
                    ) : (
                      <span className="text-xs text-[#475569]">Chưa có</span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    {item.isOwnSubmission ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#475569]">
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
                          className="min-h-[44px] rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                        >
                          Yêu cầu nộp lại
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDisqualify(item)}
                          className="min-h-[44px] rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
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
          className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4"
        >
          <p className="text-xs font-bold text-amber-900">
            Nhập lý do yêu cầu nộp lại hồ sơ Vòng 2 (5–500 ký tự)
          </p>
          <textarea
            rows={2}
            required
            minLength={5}
            maxLength={500}
            value={reviewReason}
            onChange={(e) => setReviewReason(e.target.value)}
            placeholder="Ví dụ: File SVG bị lỗi font chưa convert outline, vui lòng xuất lại SVG."
            className="w-full rounded-xl border border-amber-300 bg-[#FFFFFF] p-2.5 text-sm text-[#1E293B]"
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
              className="min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 text-sm font-semibold text-[#475569]"
            >
              Hủy
            </button>
          </div>
        </form>
      )}

      {tieReserveModal && (
        <div className="space-y-3 rounded-xl border-2 border-rose-200 bg-rose-50 p-4">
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
                className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-rose-200 bg-[#FFFFFF] p-3"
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
                  alt={res.anonymousCode ?? res.title}
                  className="h-12 w-12 rounded-lg border border-[#E2E8F0] object-contain"
                />
                <div>
                  <p className="text-sm font-bold text-[#1E293B]">
                    {res.anonymousCode ?? 'Dự bị'} — {res.title}
                  </p>
                  {res.isOwnSubmission && (
                    <p className="text-xs font-semibold text-rose-700">Bài của bạn</p>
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
              className="min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 text-sm font-semibold text-[#475569]"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function FinalTiebreakOpsPanel({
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
    <section className="space-y-5 rounded-2xl border border-rose-200 bg-[#FFFFFF] p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-rose-900">Điều hành Vòng phụ Tie-break 24h</h2>
          <p className="text-xs text-[#475569]">
            Hết hạn lúc: {formatDateTimeVi(contest.tiebreakEndsAt) || 'Chưa xác định'}
          </p>
        </div>
        {countdown && (
          <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3.5 text-sm font-bold text-rose-700">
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
          className="min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 text-sm font-semibold text-[#1E293B] hover:border-[#0284C7] hover:bg-[#E0F2FE] disabled:opacity-60"
        >
          Gia hạn thêm 24 giờ
        </button>

        {!confirmEarlyClose ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirmEarlyClose(true)}
            className="min-h-[44px] rounded-xl border border-amber-300 bg-amber-50 px-4 text-sm font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
          >
            Đóng sớm Tie-break
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2">
            <span className="text-xs font-semibold text-amber-900">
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
              className="min-h-[44px] rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-3 text-xs font-semibold text-[#475569]"
            >
              Hủy
            </button>
          </div>
        )}
      </div>

      <form
        onSubmit={handleManualResolve}
        className="space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
      >
        <div className="flex items-center gap-2 text-sm font-bold text-[#1E293B]">
          <ShieldAlert className="h-4 w-4 text-rose-600" aria-hidden="true" />
          <span>Phân xử Quán quân thủ công (Khi hết hạn vẫn hòa phiếu)</span>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[#1E293B]">
            Chọn phương án thắng cuộc trong nhóm đồng hạng
          </label>
          <select
            value={winnerSubmissionId}
            onChange={(e) => setWinnerSubmissionId(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3 text-sm text-[#1E293B]"
          >
            {candidates.map((c) => (
              <option key={c.submissionId} value={c.submissionId}>
                {c.anonymousCode ?? ''} — {c.title} (Tổng V2: {c.r2TotalScore.toFixed(2)})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[#1E293B]">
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
            className="w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-2.5 text-sm text-[#1E293B]"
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

/**
 * BCN & Admin contest operations console (config, transitions, tiebreaks, R2 supplement ops, audit log).
 */
export function OperationsTab({
  workspace,
  nowMs,
  onRefresh,
  onNotify,
}: OperationsTabProps) {
  const { contest, ops } = workspace;
  if (!ops) return null;

  return (
    <div className="space-y-6">
      <ConfigFormPanel contest={contest} onRefresh={onRefresh} onNotify={onNotify} />

      <PhaseAdvanceCard contest={contest} ops={ops} onRefresh={onRefresh} onNotify={onNotify} />

      {contest.phase === 'r1_tiebreak' && (
        <R1TiebreakPanel ops={ops} onRefresh={onRefresh} onNotify={onNotify} />
      )}

      {contest.phase === 'r2_supplement' && (
        <R2SupplementOpsPanel ops={ops} onRefresh={onRefresh} onNotify={onNotify} />
      )}

      {contest.phase === 'r2_voting' && ops.r2Progress && (
        <section className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-sm sm:p-6">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[#0284C7]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-[#1E293B]">Tiến độ chấm điểm & bình chọn Vòng 2</h2>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <p className="text-xs font-semibold uppercase text-[#475569]">Thành viên đã bỏ phiếu</p>
              <p className="mt-1 text-2xl font-bold text-[#1E293B]">
                {ops.r2Progress.totalMemberVoters}
              </p>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <p className="text-xs font-semibold uppercase text-[#475569]">
                Giám khảo BCN hoàn tất chấm điểm
              </p>
              <p className="mt-1 text-2xl font-bold text-[#0284C7]">
                {ops.r2Progress.completedBcnJudges} / {ops.r2Progress.totalActiveBcnJudges}
              </p>
            </div>
          </div>
        </section>
      )}

      {(contest.phase === 'r2_locked' || contest.phase === 'final_tiebreak') &&
        ops.r2LockedStandings.length > 0 && (
          <section className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-bold text-[#1E293B]">
              Bảng tổng hợp điểm ẩn danh (Vòng 2 đã khóa sổ)
            </h2>
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold uppercase text-[#475569]">
                    <th className="px-3 py-3">Mã</th>
                    <th className="px-3 py-3">Phương án</th>
                    <th className="px-3 py-3 text-right">V_i</th>
                    <th className="px-3 py-3 text-right">Vote 70%</th>
                    <th className="px-3 py-3 text-right">N_i</th>
                    <th className="px-3 py-3 text-right">BCN 30%</th>
                    <th className="px-3 py-3 text-right">Tổng điểm</th>
                    <th className="px-3 py-3">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {ops.r2LockedStandings.map((row) => (
                    <tr
                      key={row.submissionId}
                      className={row.isTiebreakCandidate ? 'bg-rose-50/70' : 'bg-[#FFFFFF]'}
                    >
                      <td className="px-3 py-3 font-bold text-[#1E293B]">
                        {row.anonymousCode ?? '-'}
                      </td>
                      <td className="px-3 py-3 text-[#1E293B]">{row.title}</td>
                      <td className="px-3 py-3 text-right text-[#475569]">{row.r2VoteCount}</td>
                      <td className="px-3 py-3 text-right text-[#475569]">
                        {row.r2VoteScore.toFixed(2)}
                      </td>
                      <td className="px-3 py-3 text-right text-[#475569]">{row.r2BcnCount}</td>
                      <td className="px-3 py-3 text-right text-[#475569]">
                        {row.r2BcnScore.toFixed(2)}
                      </td>
                      <td className="px-3 py-3 text-right font-bold text-[#1E293B]">
                        {row.r2TotalScore.toFixed(2)}
                      </td>
                      <td className="px-3 py-3">
                        {row.isTiebreakCandidate ? (
                          <span className="rounded-full border border-rose-200 bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                            Đồng hạng #1
                          </span>
                        ) : (
                          <span className="text-xs text-[#475569]">-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-[#475569]">
              Công thức: <code>Vote 70% = (V_i / V_max) × 10</code>,{' '}
              <code>BCN 30% = Trung bình N_i lượt chấm (0–10)</code>,{' '}
              <code>Tổng điểm = 0.7 × Vote + 0.3 × BCN</code> (thang điểm tối đa{' '}
              <strong>10.00</strong>).
            </p>
          </section>
        )}

      {contest.phase === 'final_tiebreak' && (
        <FinalTiebreakOpsPanel
          contest={contest}
          ops={ops}
          nowMs={nowMs}
          onRefresh={onRefresh}
          onNotify={onNotify}
        />
      )}

      <section className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-2">
          <History className="h-5 w-5 text-[#0284C7]" aria-hidden="true" />
          <h2 className="text-lg font-bold text-[#1E293B]">
            Nhật ký điều hành ({ops.auditLogs.length})
          </h2>
        </div>

        {ops.auditLogs.length === 0 ? (
          <p className="mt-3 text-sm text-[#475569]">Chưa có thao tác điều hành nào được ghi nhận.</p>
        ) : (
          <ul className="mt-4 divide-y divide-[#E2E8F0]">
            {ops.auditLogs.map((log) => (
              <li key={log.id} className="py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#1E293B]">
                    {log.actorLabel} — <code className="text-[#0369A1]">{log.action}</code>
                  </span>
                  <span className="text-xs text-[#475569]">{formatDateTimeVi(log.createdAt)}</span>
                </div>
                {Object.keys(log.details).length > 0 && (
                  <p className="mt-1 break-words font-mono text-xs text-[#475569]">
                    {JSON.stringify(log.details)}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
