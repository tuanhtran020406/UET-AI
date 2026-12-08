'use client';

import React, { useEffect, useState } from 'react';
import { Settings } from 'lucide-react';
import type { LogoContestWorkspaceDTO } from '@/modules/logo-contest/types';
import {
  ApiClientError,
  apiRequest,
  localDatetimeInputToIso,
  toLocalDatetimeInputValue,
  type NotifyFn,
} from './utils';

export function ConfigFormPanel({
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
    <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm sm:p-6">
      <div className="flex items-center gap-2">
        <Settings className="h-5 w-5 text-[var(--brand-teal)]" aria-hidden="true" />
        <h2 className="text-lg font-bold text-[var(--ink-primary)]">Cấu hình cuộc thi</h2>
      </div>
      {isPublished && (
        <p className="mt-1 text-xs font-medium text-[var(--status-warning)]">
          Cuộc thi đã công bố kết quả chính thức — không thể chỉnh sửa cấu hình.
        </p>
      )}

      <form onSubmit={handleSaveConfig} className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-semibold text-[var(--ink-primary)]">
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
            className="min-h-[44px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--ink-primary)] disabled:bg-[var(--bg-subtle)] disabled:text-[var(--ink-secondary)]"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-semibold text-[var(--ink-primary)]">Mô tả ngắn</label>
          <textarea
            rows={2}
            disabled={isPublished}
            maxLength={2000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--ink-primary)] disabled:bg-[var(--bg-subtle)] disabled:text-[var(--ink-secondary)]"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--ink-primary)]">
            Slug sự kiện Core (liên kết thể lệ)
          </label>
          <input
            type="text"
            disabled={isPublished}
            value={coreEventSlug}
            onChange={(e) => setCoreEventSlug(e.target.value)}
            placeholder="logo-contest-2026"
            className="min-h-[44px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--ink-primary)] disabled:bg-[var(--bg-subtle)] disabled:text-[var(--ink-secondary)]"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--ink-primary)]">
            Hạn chót giai đoạn hiện tại
          </label>
          <input
            type="datetime-local"
            disabled={isPublished}
            value={deadlineLocal}
            onChange={(e) => setDeadlineLocal(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--ink-primary)] disabled:bg-[var(--bg-subtle)] disabled:text-[var(--ink-secondary)]"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-semibold text-[var(--ink-primary)]">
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
            className="min-h-[44px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--ink-primary)] disabled:bg-[var(--bg-subtle)] disabled:text-[var(--ink-secondary)]"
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
