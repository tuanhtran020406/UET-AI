'use client';

import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Edit3,
  FileCode2,
  PlusCircle,
  Trash2,
  Upload,
  ZoomIn,
} from 'lucide-react';
import {
  MAX_SUBMISSIONS_PER_MEMBER,
  type AnonymousSubmissionDTO,
  type ContestPhase,
} from '@/modules/logo-contest/types';
import {
  ApiClientError,
  R2_STATUS_LABELS,
  SCREENING_STATUS_META,
  SUPPLEMENT_STATUS_META,
  apiRequest,
  type LightboxImageState,
  type NotifyFn,
} from './utils';

type MySubmissionsTabProps = {
  phase: ContestPhase;
  mySubmissions: AnonymousSubmissionDTO[];
  onRefresh: () => Promise<void>;
  onOpenLightbox: (image: LightboxImageState) => void;
  onNotify: NotifyFn;
};

type DimensionCheckResult = {
  width: number;
  height: number;
  valid: boolean;
  note: string;
};

function inspectImageDimensions(file: File): Promise<DimensionCheckResult> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;
      URL.revokeObjectURL(objectUrl);
      const valid = width > 0 && height > 0;
      const note = valid
        ? `Kích thước ảnh: ${width}×${height}px`
        : 'Không đọc được kích thước ảnh. Vui lòng chọn tệp PNG hoặc JPG hợp lệ.';
      resolve({ width, height, valid, note });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({
        width: 0,
        height: 0,
        valid: false,
        note: 'Không đọc được kích thước ảnh. Vui lòng chọn tệp PNG hoặc JPG hợp lệ.',
      });
    };
    img.src = objectUrl;
  });
}

function SubmissionEntryCard({
  submission,
  index,
  phase,
  onRefresh,
  onOpenLightbox,
  onNotify,
}: {
  submission: AnonymousSubmissionDTO;
  index: number;
  phase: ContestPhase;
  onRefresh: () => Promise<void>;
  onOpenLightbox: (image: LightboxImageState) => void;
  onNotify: NotifyFn;
}) {
  const [editing, setEditing] = useState(false);
  const [editFile, setEditFile] = useState<File | null>(null);
  const [editDimCheck, setEditDimCheck] = useState<DimensionCheckResult | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [meaningText, setMeaningText] = useState(submission.meaningText ?? '');
  const [savingSupplement, setSavingSupplement] = useState(false);

  const editFileInputRef = useRef<HTMLInputElement>(null);

  const screeningMeta = SCREENING_STATUS_META[submission.screeningStatus];
  const supplementMeta = SUPPLEMENT_STATUS_META[submission.supplementStatus];
  const canEditInR1 =
    phase === 'r1_submission' &&
    (submission.screeningStatus === 'pending' || submission.screeningStatus === 'rejected');
  const canWithdrawInR1 = phase === 'r1_submission';
  const showSupplementForm =
    phase === 'r2_supplement' && submission.r2Status === 'finalist';

  async function handleEditFileChange(file: File | null) {
    setEditFile(file);
    if (!file) {
      setEditDimCheck(null);
      return;
    }
    setEditDimCheck(await inspectImageDimensions(file));
  }

  async function handleUpdateSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!editFile) {
      onNotify('error', 'Vui lòng chọn tệp ảnh mới để cập nhật');
      return;
    }

    const formData = new FormData();
    formData.set('file', editFile);

    setSavingEdit(true);
    try {
      await apiRequest(`/api/events/logo-contest/submissions/${submission.id}`, {
        method: 'PATCH',
        body: formData,
      });
      setEditing(false);
      setEditFile(null);
      setEditDimCheck(null);
      if (editFileInputRef.current) {
        editFileInputRef.current.value = '';
      }
      await onRefresh();
      onNotify('success', 'Đã cập nhật phương án dự thi và đưa vào hàng chờ duyệt');
    } catch (error) {
      const msg =
        error instanceof ApiClientError ? error.message : 'Không thể cập nhật bài dự thi';
      onNotify('error', msg);
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await apiRequest(`/api/events/logo-contest/submissions/${submission.id}`, {
        method: 'DELETE',
      });
      await onRefresh();
      onNotify('success', 'Đã rút bài dự thi thành công');
    } catch (error) {
      const msg = error instanceof ApiClientError ? error.message : 'Không thể rút bài dự thi';
      onNotify('error', msg);
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  async function handleSupplementSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmedMeaning = meaningText.trim();
    if (trimmedMeaning.length < 20 || trimmedMeaning.length > 3000) {
      onNotify('error', 'Giải thích ý nghĩa logo phải có từ 20 đến 3000 ký tự');
      return;
    }

    setSavingSupplement(true);
    try {
      await apiRequest(`/api/events/logo-contest/submissions/${submission.id}/supplement`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meaningText: trimmedMeaning }),
      });
      await onRefresh();
      onNotify('success', 'Đã nộp mô tả ý nghĩa logo Vòng 2 thành công');
    } catch (error) {
      const msg =
        error instanceof ApiClientError ? error.message : 'Không thể nộp bổ sung Vòng 2';
      onNotify('error', msg);
    } finally {
      setSavingSupplement(false);
    }
  }

  return (
    <article className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm">
      <div className="grid gap-5 md:grid-cols-[200px_1fr]">
        <div className="relative aspect-square overflow-hidden rounded-[8px] border border-[var(--border-hairline)] artwork-stage-light">
          <img
            src={submission.imageUrl}
            alt={`Phương án #${index}`}
            className="h-full w-full object-contain p-3"
          />
          {phase === 'published' && submission.anonymousCode && (
            <span className="absolute left-2.5 top-2.5 rounded-full bg-[var(--brand-primary)]/90 px-2.5 py-0.5 text-xs font-bold text-white">
              {submission.anonymousCode}
            </span>
          )}
          <button
            type="button"
            onClick={() =>
              onOpenLightbox({
                imageUrl: submission.imageUrl,
                title: `Phương án #${index}`,
                code: phase === 'published' ? submission.anonymousCode : null,
              })
            }
            aria-label={`Phóng to phương án #${index}`}
            className="absolute bottom-2.5 right-2.5 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 text-[var(--ink-primary)] shadow-sm hover:bg-[var(--brand-primary-soft)]"
          >
            <ZoomIn className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-lg font-bold text-[var(--ink-primary)]">Phương án #{index}</h3>
              <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                Kích thước: {submission.imageWidth}×{submission.imageHeight}px
                {submission.r2Status !== 'none' && (
                  <> • Trạng thái Vòng 2: {R2_STATUS_LABELS[submission.r2Status]}</>
                )}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <span
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${screeningMeta.className}`}
              >
                {screeningMeta.label}
              </span>
              {submission.r2Status === 'finalist' && (
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${supplementMeta.className}`}
                >
                  Mô tả Vòng 2: {supplementMeta.label}
                </span>
              )}
            </div>
          </div>

          {submission.screeningStatus === 'rejected' && submission.rejectionReason && (
            <div className="rounded-xl border border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] p-3.5 text-sm text-[var(--status-danger)]">
              <p className="font-semibold">Lý do bị từ chối sơ loại:</p>
              <p className="mt-1">{submission.rejectionReason}</p>
            </div>
          )}

          {submission.supplementRevisionReason && (
            <div className="rounded-xl border border-[var(--status-warning)]/30 bg-[var(--status-warning-soft)] p-3.5 text-sm text-[var(--status-warning)]">
              <p className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                Yêu cầu nộp lại hồ sơ Vòng 2:
              </p>
              <p className="mt-1">{submission.supplementRevisionReason}</p>
            </div>
          )}

          {(canEditInR1 || canWithdrawInR1) && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {canEditInR1 && (
                <button
                  type="button"
                  onClick={() => {
                    const nextEditing = !editing;
                    setEditing(nextEditing);
                    if (!nextEditing) {
                      setEditFile(null);
                      setEditDimCheck(null);
                      if (editFileInputRef.current) {
                        editFileInputRef.current.value = '';
                      }
                    }
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--ink-primary)] hover:border-[var(--brand-primary)] hover:bg-[var(--brand-primary-soft)]"
                >
                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                  <span>{editing ? 'Đóng chỉnh sửa' : 'Chỉnh sửa / Nộp lại'}</span>
                </button>
              )}

              {canWithdrawInR1 && !confirmDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--status-danger)]/30 bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--status-danger)] hover:bg-[var(--status-danger-soft)]"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Rút bài dự thi</span>
                </button>
              )}

              {canWithdrawInR1 && confirmDelete && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] px-3 py-2">
                  <span className="text-xs font-semibold text-[var(--status-danger)]">
                    Xác nhận rút vĩnh viễn bài này?
                  </span>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleDelete}
                    className="min-h-[44px] rounded-lg bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                  >
                    {deleting ? 'Đang rút...' : 'Đồng ý rút'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[44px] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink-secondary)]"
                  >
                    Hủy
                  </button>
                </div>
              )}
            </div>
          )}

          {editing && canEditInR1 && (
            <form
              onSubmit={handleUpdateSubmit}
              className="mt-3 space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4"
            >
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-primary)]">
                  Thay ảnh mới (PNG/JPG tối đa 10MB)
                </label>
                <input
                  ref={editFileInputRef}
                  type="file"
                  required
                  accept="image/png,image/jpeg"
                  onChange={(e) => handleEditFileChange(e.target.files?.[0] ?? null)}
                  className="block w-full text-sm text-[var(--ink-secondary)] file:mr-3 file:min-h-[44px] file:rounded-lg file:border file:border-[var(--border-hairline)] file:bg-[var(--bg-surface)] file:px-3 file:text-xs file:font-semibold file:text-[var(--ink-primary)]"
                />
                {editDimCheck && (
                  <p
                    className={`mt-1 text-xs font-medium ${
                      editDimCheck.valid ? 'text-[var(--status-success)]' : 'text-[var(--status-warning)]'
                    }`}
                  >
                    {editDimCheck.note}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={savingEdit}
                className="inline-flex min-h-[44px] items-center rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
              >
                {savingEdit ? 'Đang lưu...' : 'Lưu thay đổi'}
              </button>
            </form>
          )}

          {showSupplementForm && (
            <form
              onSubmit={handleSupplementSubmit}
              className="mt-4 space-y-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-4"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--brand-primary-ink)]">
                <FileCode2 className="h-4 w-4" aria-hidden="true" />
                <span>Hồ sơ bổ sung Chung kết Vòng 2</span>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <label className="font-semibold text-[var(--ink-primary)]">
                    Giải thích ý nghĩa thiết kế (20–3000 ký tự)
                  </label>
                  <span className="text-[var(--ink-secondary)]">{meaningText.trim().length}/3000</span>
                </div>
                <textarea
                  rows={4}
                  required
                  minLength={20}
                  maxLength={3000}
                  value={meaningText}
                  onChange={(e) => setMeaningText(e.target.value)}
                  placeholder="Mô tả ý tưởng chủ đạo, bảng màu, biểu tượng AI và thông điệp của logo..."
                  className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--ink-primary)] focus:border-[var(--brand-primary)] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={savingSupplement}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>{savingSupplement ? 'Đang lưu...' : 'Nộp mô tả Vòng 2'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </article>
  );
}

/**
 * Participant submission dashboard (up to 3 R1 entries + R2 finalist supplement upload).
 */
export function MySubmissionsTab({
  phase,
  mySubmissions,
  onRefresh,
  onOpenLightbox,
  onNotify,
}: MySubmissionsTabProps) {
  const [file, setFile] = useState<File | null>(null);
  const [dimCheck, setDimCheck] = useState<DimensionCheckResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const createFileInputRef = useRef<HTMLInputElement>(null);

  const canCreateNew =
    phase === 'r1_submission' && mySubmissions.length < MAX_SUBMISSIONS_PER_MEMBER;

  async function handleNewFileChange(nextFile: File | null) {
    setFile(nextFile);
    if (!nextFile) {
      setDimCheck(null);
      return;
    }
    setDimCheck(await inspectImageDimensions(nextFile));
  }

  async function handleCreateSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!file) {
      onNotify('error', 'Vui lòng chọn tệp ảnh PNG hoặc JPG');
      return;
    }

    const formData = new FormData();
    formData.set('file', file);

    setSubmitting(true);
    try {
      await apiRequest('/api/events/logo-contest/submissions', {
        method: 'POST',
        body: formData,
      });
      setFile(null);
      setDimCheck(null);
      if (createFileInputRef.current) {
        createFileInputRef.current.value = '';
      }
      await onRefresh();
      onNotify('success', 'Đã nộp phương án dự thi thành công');
    } catch (error) {
      const msg = error instanceof ApiClientError ? error.message : 'Không thể nộp bài dự thi';
      onNotify('error', msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {phase === 'r1_submission' && (
        <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[var(--ink-primary)]">Nộp phương án mới</h2>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                Hỗ trợ PNG/JPG tối đa 10MB, mọi tỷ lệ &amp; độ phân giải (tối đa{' '}
                {MAX_SUBMISSIONS_PER_MEMBER} phương án).
              </p>
            </div>
            <span className="rounded-full border border-[var(--border-strong)] bg-[var(--brand-primary-soft)] px-3 py-1 text-xs font-bold text-[var(--brand-primary-ink)]">
              Đã nộp {mySubmissions.length}/{MAX_SUBMISSIONS_PER_MEMBER}
            </span>
          </div>

          {canCreateNew ? (
            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-primary)]">
                  Tệp ảnh logo (PNG / JPG tối đa 10MB)
                </label>
                <input
                  ref={createFileInputRef}
                  type="file"
                  required
                  accept="image/png,image/jpeg"
                  onChange={(e) => handleNewFileChange(e.target.files?.[0] ?? null)}
                  className="block w-full text-sm text-[var(--ink-secondary)] file:mr-3 file:min-h-[44px] file:rounded-xl file:border file:border-[var(--border-hairline)] file:bg-[var(--bg-subtle)] file:px-4 file:text-xs file:font-semibold file:text-[var(--ink-primary)]"
                />
                {dimCheck && (
                  <p
                    className={`mt-1.5 text-xs font-medium ${
                      dimCheck.valid ? 'text-[var(--status-success)]' : 'text-[var(--status-warning)]'
                    }`}
                  >
                    {dimCheck.note}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
              >
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? 'Đang tải lên...' : 'Nộp phương án dự thi'}</span>
              </button>
            </form>
          ) : (
            <p className="mt-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3.5 text-sm text-[var(--ink-secondary)]">
              Bạn đã đạt giới hạn tối đa {MAX_SUBMISSIONS_PER_MEMBER} phương án dự thi. Bạn vẫn có
              thể chỉnh sửa các bài chưa duyệt hoặc rút bớt để nộp phương án mới.
            </p>
          )}
        </section>
      )}

      <section className="space-y-4">
        <h2 className="text-lg font-bold text-[var(--ink-primary)]">
          Danh sách bài nộp của tôi ({mySubmissions.length})
        </h2>

        {mySubmissions.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--ink-secondary)]">
            Bạn chưa nộp phương án nào trong cuộc thi này.
          </div>
        ) : (
          <div className="space-y-4">
            {mySubmissions.map((submission, idx) => (
              <SubmissionEntryCard
                key={submission.id}
                submission={submission}
                index={idx + 1}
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
