'use client';

import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import type { AnonymousSubmissionDTO } from '@/modules/logo-contest/types';
import { ApiClientError, apiRequest, type NotifyFn } from './utils';

const QUICK_BCN_SCORES = [5.0, 6.0, 7.0, 7.5, 8.0, 8.5, 9.0, 9.5, 10.0] as const;

export function BcnJudgeScorePanel({
  submission,
  onSaved,
  onNotify,
}: {
  submission: AnonymousSubmissionDTO;
  onSaved: () => Promise<void>;
  onNotify: NotifyFn;
}) {
  const [scoreInput, setScoreInput] = useState<string>(
    submission.myBcnScore !== null ? String(submission.myBcnScore) : '',
  );
  const [noteInput, setNoteInput] = useState<string>(submission.myBcnNote ?? '');
  const [saving, setSaving] = useState(false);

  if (submission.isOwnSubmission) {
    return (
      <div className="mt-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3 text-sm text-[var(--ink-secondary)]">
        <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
          <Lock className="h-4 w-4 text-[var(--brand-teal)]" aria-hidden="true" />
          Bài của bạn
        </span>
        <p className="mt-1 text-xs text-[var(--ink-secondary)]">
          Giám khảo không tự chấm điểm bài dự thi của chính mình.
        </p>
      </div>
    );
  }

  async function handleSaveScore(event: React.FormEvent) {
    event.preventDefault();
    const numeric = Number(scoreInput);
    if (Number.isNaN(numeric) || scoreInput.trim() === '') {
      onNotify('error', 'Vui lòng nhập điểm từ 0.0 đến 10.0');
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/api/events/logo-contest/scores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submissionId: submission.id,
          score: numeric,
          note: noteInput.trim() || null,
        }),
      });
      await onSaved();
      onNotify('success', 'Đã lưu điểm BCN thành công');
    } catch (error) {
      const msg = error instanceof ApiClientError ? error.message : 'Không thể lưu điểm BCN';
      onNotify('error', msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSaveScore}
      className="mt-4 space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--brand-primary-ink)]">
          Chấm điểm chuyên môn BCN (0.0 – 10.0)
        </span>
        {submission.myBcnScore !== null && (
          <span className="rounded-full border border-[var(--status-success)]/30 bg-[var(--status-success-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--status-success)]">
            Đã chấm: {submission.myBcnScore.toFixed(1)}
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {QUICK_BCN_SCORES.map((val) => {
          const isSelected = Number(scoreInput) === val && scoreInput.trim() !== '';
          return (
            <button
              key={val}
              type="button"
              onClick={() => setScoreInput(val.toFixed(1))}
              className={`min-h-[44px] min-w-[44px] rounded-lg border px-3 text-xs font-semibold transition-colors ${
                isSelected
                  ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[var(--brand-primary)] hover:bg-[var(--brand-primary-soft)]'
              }`}
            >
              {val.toFixed(1)}
            </button>
          );
        })}
      </div>

      <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">Điểm (bước 0.1)</label>
          <input
            type="number"
            min="0"
            max="10"
            step="0.1"
            value={scoreInput}
            onChange={(e) => setScoreInput(e.target.value)}
            placeholder="8.5"
            className="min-h-[44px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--ink-primary)] focus:border-[var(--brand-primary)] focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
            Nhận xét nội bộ (tuỳ chọn)
          </label>
          <input
            type="text"
            maxLength={500}
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder="Ghi chú chuyên môn riêng của giám khảo..."
            className="min-h-[44px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--ink-primary)] focus:border-[var(--brand-primary)] focus:outline-none"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
      >
        {saving ? 'Đang lưu...' : 'Lưu điểm'}
      </button>
    </form>
  );
}
