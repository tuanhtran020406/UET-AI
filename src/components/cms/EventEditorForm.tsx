'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Plus, QrCode, Save, Trash2 } from 'lucide-react';
import { ImageUploader } from '@/components/cms/ImageUploader';
import {
  cmsInputClass,
  cmsTextareaClass,
  fromDatetimeLocalValue,
  toSlug,
} from '@/components/cms/cms-utils';
import type {
  EventFormat,
  EventLifecycleStatus,
  EventRecord,
  EventVisibility,
} from '@/modules/events/types';
import { EventResourcesRecapSection } from './EventResourcesRecapSection';
import { EventSpeakersTimelineSection } from './EventSpeakersTimelineSection';
import {
  LIFECYCLE_LABELS,
  VISIBILITY_LABELS,
  createEmptyEventDraft,
  eventRecordToDraft,
  type EventDraft,
} from './event-draft';

type EventEditorFormProps = {
  initialEvents: EventRecord[];
  initialHydratedEventId?: string | null;
};

/**
 * Full CMS CRUD manager for Public & Internal events, speakers, timeline,
 * Dynamic QR download links, recap gallery, and Drive resources.
 */
export function EventEditorForm({
  initialEvents,
  initialHydratedEventId = null,
}: EventEditorFormProps) {
  const [events, setEvents] = useState<EventRecord[]>(initialEvents);
  const [draft, setDraft] = useState<EventDraft>(() =>
    initialEvents[0] ? eventRecordToDraft(initialEvents[0]) : createEmptyEventDraft(),
  );
  const [hydratedEventId, setHydratedEventId] = useState<string | null>(initialHydratedEventId);
  const [isHydrating, setIsHydrating] = useState<boolean>(
    Boolean(initialEvents[0] && initialHydratedEventId !== initialEvents[0].id),
  );
  const [hydrateError, setHydrateError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [pendingRecapImage, setPendingRecapImage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const hydrateEventDetail = useCallback(async (eventId: string) => {
    const seq = ++requestSeqRef.current;
    setIsHydrating(true);
    setHydrateError(null);

    try {
      const response = await fetch(`/api/cms/events/${eventId}`, { cache: 'no-store' });
      const result = (await response.json()) as {
        ok?: boolean;
        event?: EventRecord;
        error?: string;
      };

      if (seq !== requestSeqRef.current) {
        return;
      }

      if (!response.ok || !result.ok || !result.event) {
        setHydrateError(
          result.error ?? 'Không thể tải đầy đủ chi tiết & tài nguyên Drive của sự kiện.',
        );
        return;
      }

      const fullEvent = result.event;
      setEvents((prev) => prev.map((item) => (item.id === fullEvent.id ? fullEvent : item)));
      setDraft(eventRecordToDraft(fullEvent));
      setHydratedEventId(fullEvent.id);
    } catch {
      if (seq !== requestSeqRef.current) {
        return;
      }
      setHydrateError('Lỗi kết nối khi tải tài nguyên sự kiện.');
    } finally {
      if (seq === requestSeqRef.current) {
        setIsHydrating(false);
      }
    }
  }, []);

  useEffect(() => {
    const first = initialEvents[0];
    if (first && initialHydratedEventId !== first.id) {
      void hydrateEventDetail(first.id);
    }
    // Only run on initial mount for initialEvents[0] hydration if needed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredEvents = events.filter((item) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return item.title.toLowerCase().includes(q) || item.slug.toLowerCase().includes(q);
  });

  function selectEvent(event: EventRecord) {
    setFeedback(null);
    setPendingRecapImage(null);
    setDraft(eventRecordToDraft(event));
    setHydratedEventId(null);
    void hydrateEventDetail(event.id);
  }

  function startNewEvent() {
    requestSeqRef.current += 1;
    setFeedback(null);
    setHydrateError(null);
    setIsHydrating(false);
    setHydratedEventId(null);
    setPendingRecapImage(null);
    setDraft(createEmptyEventDraft());
  }

  const isExistingUnready = Boolean(draft.id) && (isHydrating || hydratedEventId !== draft.id);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isSaving || isExistingUnready) {
      setFeedback({
        type: 'error',
        message: 'Đang tải đầy đủ tài nguyên sự kiện, chưa thể lưu để tránh mất dữ liệu.',
      });
      return;
    }
    setFeedback(null);
    setIsSaving(true);

    try {
      const tags = draft.tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const payload = {
        slug: draft.slug.trim().toLowerCase(),
        title: draft.title.trim(),
        summary: draft.summary.trim(),
        contentMd: draft.contentMd,
        coverImageUrl: draft.coverImageUrl,
        visibility: draft.visibility,
        lifecycleStatus: draft.lifecycleStatus,
        eventType: draft.eventType.trim() || 'workshop',
        tags,
        startAt: fromDatetimeLocalValue(draft.startAt),
        endAt: fromDatetimeLocalValue(draft.endAt),
        format: draft.format,
        location: draft.location.trim() || null,
        registrationUrl: draft.registrationUrl.trim() || null,
        speakers: draft.speakers
          .filter((s) => s.name.trim())
          .map((s) => ({
            name: s.name.trim(),
            role: s.role?.trim() || null,
            organization: s.organization?.trim() || null,
            bio: s.bio?.trim() || null,
            avatarUrl: s.avatarUrl || null,
          })),
        timeline: draft.timeline
          .filter((t) => t.time.trim() && t.title.trim())
          .map((t) => ({
            time: t.time.trim(),
            title: t.title.trim(),
            description: t.description?.trim() || null,
          })),
        recapMd: draft.recapMd.trim() ? draft.recapMd : null,
        recapGallery: draft.recapGallery,
        isFeatured: draft.isFeatured,
        resources: draft.resources
          .filter((r) => r.title.trim() && r.url.trim())
          .map((r, idx) => ({
            ...(r.id ? { id: r.id } : {}),
            title: r.title.trim(),
            resourceType: r.resourceType,
            url: r.url.trim(),
            visibility: r.visibility,
            sortOrder: Number.isFinite(Number(r.sortOrder)) ? Number(r.sortOrder) : idx,
          })),
      };

      const isEditing = Boolean(draft.id);
      const endpoint = isEditing ? `/api/cms/events/${draft.id}` : '/api/cms/events';
      const response = await fetch(endpoint, {
        method: isEditing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const result = (await response.json()) as {
        ok?: boolean;
        event?: EventRecord;
        error?: string;
      };

      if (!response.ok || !result.ok || !result.event) {
        setFeedback({
          type: 'error',
          message: result.error ?? 'Không thể lưu sự kiện. Vui lòng kiểm tra lại dữ liệu.',
        });
        return;
      }

      const saved = result.event;
      setEvents((prev) => {
        const exists = prev.some((item) => item.id === saved.id);
        return exists ? prev.map((item) => (item.id === saved.id ? saved : item)) : [saved, ...prev];
      });
      setDraft(eventRecordToDraft(saved));
      setHydratedEventId(saved.id);
      setFeedback({
        type: 'success',
        message: isEditing ? 'Đã cập nhật sự kiện thành công.' : 'Đã tạo sự kiện mới thành công.',
      });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối máy chủ khi lưu sự kiện.' });
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!draft.id || isDeleting) return;
    if (!window.confirm(`Xác nhận xóa sự kiện "${draft.title || draft.slug}"?`)) {
      return;
    }

    setIsDeleting(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/cms/events/${draft.id}`, { method: 'DELETE' });
      const result = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) {
        setFeedback({ type: 'error', message: result.error ?? 'Không thể xóa sự kiện.' });
        return;
      }

      const remaining = events.filter((item) => item.id !== draft.id);
      setEvents(remaining);
      if (remaining[0]) {
        setDraft(eventRecordToDraft(remaining[0]));
        setHydratedEventId(null);
        void hydrateEventDetail(remaining[0].id);
      } else {
        setHydratedEventId(null);
        setDraft(createEmptyEventDraft());
      }
      setFeedback({ type: 'success', message: 'Đã xóa sự kiện.' });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi xóa sự kiện.' });
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Event List Sidebar */}
      <section className="space-y-4 lg:col-span-4">
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[var(--ink-primary)]">
              Danh sách sự kiện ({events.length})
            </h2>
            <button
              type="button"
              onClick={startNewEvent}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-3.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Tạo mới</span>
            </button>
          </div>

          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tên hoặc slug..."
            aria-label="Tìm sự kiện"
            className={`${cmsInputClass} mb-3`}
          />

          <div className="max-h-[540px] space-y-2 overflow-y-auto pr-1">
            {filteredEvents.map((event) => {
              const selected = draft.id === event.id;
              return (
                <button
                  key={event.id}
                  type="button"
                  onClick={() => selectEvent(event)}
                  className={`w-full rounded-xl border p-3 text-left transition-colors ${
                    selected
                      ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]/50'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] hover:border-[var(--brand-primary)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="line-clamp-2 text-sm font-semibold text-[var(--ink-primary)]">
                      {event.title}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 font-medium text-[var(--ink-secondary)] ring-1 ring-[var(--border-hairline)]">
                      {VISIBILITY_LABELS[event.visibility]}
                    </span>
                    <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 font-medium text-[var(--brand-primary-ink)] ring-1 ring-[var(--border-hairline)]">
                      {LIFECYCLE_LABELS[event.lifecycleStatus]}
                    </span>
                    <span className="text-[var(--ink-secondary)]">· {event.registrationClicks} lượt QR</span>
                  </div>
                </button>
              );
            })}
            {filteredEvents.length === 0 ? (
              <p className="py-4 text-center text-sm text-[var(--ink-secondary)]">
                Không tìm thấy sự kiện phù hợp.
              </p>
            ) : null}
          </div>
        </div>
      </section>

      {/* Event Editor Form */}
      <section className="lg:col-span-8">
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
            <div>
              <h2 className="text-lg font-bold text-[var(--ink-primary)]">
                {draft.id ? 'Chỉnh sửa sự kiện' : 'Tạo sự kiện mới'}
              </h2>
              <p className="text-xs text-[var(--ink-secondary)]">
                Hỗ trợ Markdown + LaTeX ($...$), Dynamic QR và phân tách ảnh Public/Internal.
              </p>
            </div>
            {draft.id ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--status-danger)]/30 bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--status-danger)] hover:bg-[var(--status-danger-soft)] disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>{isDeleting ? 'Đang xóa...' : 'Xóa sự kiện'}</span>
              </button>
            ) : null}
          </div>

          {isHydrating ? (
            <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--brand-primary-soft)]/60 px-4 py-3 text-sm font-medium text-[var(--brand-primary-ink)]">
              Đang tải chi tiết sự kiện &amp; tài nguyên Drive...
            </div>
          ) : null}

          {hydrateError && draft.id ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] px-4 py-3 text-sm font-medium text-[var(--status-danger)]"
            >
              <span>{hydrateError}</span>
              <button
                type="button"
                onClick={() => void hydrateEventDetail(draft.id!)}
                className="min-h-[36px] rounded-lg border border-red-300 bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--status-danger)] hover:bg-red-100"
              >
                Thử tải lại
              </button>
            </div>
          ) : null}

          {feedback ? (
            <div
              role="alert"
              className={`rounded-xl border px-4 py-3 text-sm font-medium ${
                feedback.type === 'success'
                  ? 'border-[var(--status-success)]/30 bg-[var(--status-success-soft)] text-[var(--status-success)]'
                  : 'border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] text-[var(--status-danger)]'
              }`}
            >
              {feedback.message}
            </div>
          ) : null}

          {/* Core metadata */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                Tiêu đề sự kiện *
              </label>
              <input
                type="text"
                required
                value={draft.title}
                onChange={(e) => {
                  const nextTitle = e.target.value;
                  setDraft((prev) => ({
                    ...prev,
                    title: nextTitle,
                    slug: prev.id || prev.slug ? prev.slug : toSlug(nextTitle),
                  }));
                }}
                placeholder="VD: Seminar LLM & RAG Thực chiến 2026"
                className={cmsInputClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">Slug URL *</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={draft.slug}
                  onChange={(e) => setDraft((prev) => ({ ...prev, slug: e.target.value }))}
                  placeholder="seminar-llm-rag-2026"
                  className={cmsInputClass}
                />
                <button
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, slug: toSlug(prev.title) }))}
                  className="min-h-[44px] shrink-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                >
                  Tạo slug
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                Loại sự kiện
              </label>
              <input
                type="text"
                value={draft.eventType}
                onChange={(e) => setDraft((prev) => ({ ...prev, eventType: e.target.value }))}
                placeholder="workshop / seminar / hackathon"
                className={cmsInputClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                Chế độ hiển thị (Visibility)
              </label>
              <select
                value={draft.visibility}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, visibility: e.target.value as EventVisibility }))
                }
                className={cmsInputClass}
              >
                <option value="public">Công khai (Public)</option>
                <option value="internal">Nội bộ CLB (Internal)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                Trạng thái vòng đời
              </label>
              <select
                value={draft.lifecycleStatus}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    lifecycleStatus: e.target.value as EventLifecycleStatus,
                  }))
                }
                className={cmsInputClass}
              >
                <option value="draft">Bản nháp (Draft)</option>
                <option value="open">Công bố / Đang mở (Open)</option>
                <option value="ended">Đã kết thúc (Ended)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                Thời gian bắt đầu
              </label>
              <input
                type="datetime-local"
                value={draft.startAt}
                onChange={(e) => setDraft((prev) => ({ ...prev, startAt: e.target.value }))}
                className={cmsInputClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                Thời gian kết thúc
              </label>
              <input
                type="datetime-local"
                value={draft.endAt}
                onChange={(e) => setDraft((prev) => ({ ...prev, endAt: e.target.value }))}
                className={cmsInputClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">Hình thức</label>
              <select
                value={draft.format}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, format: e.target.value as EventFormat }))
                }
                className={cmsInputClass}
              >
                <option value="offline">Trực tiếp (Offline)</option>
                <option value="online">Trực tuyến (Online)</option>
                <option value="hybrid">Kết hợp (Hybrid)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">Địa điểm</label>
              <input
                type="text"
                value={draft.location}
                onChange={(e) => setDraft((prev) => ({ ...prev, location: e.target.value }))}
                placeholder="VD: Giảng đường G2, UET - VNU"
                className={cmsInputClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                Link đăng ký đích (cho Dynamic QR `/dang-ky/[slug]`)
              </label>
              <input
                type="text"
                value={draft.registrationUrl}
                onChange={(e) => setDraft((prev) => ({ ...prev, registrationUrl: e.target.value }))}
                placeholder="https://forms.gle/... hoặc /events/..."
                className={cmsInputClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                Thẻ (phân tách bằng dấu phẩy)
              </label>
              <input
                type="text"
                value={draft.tagsText}
                onChange={(e) => setDraft((prev) => ({ ...prev, tagsText: e.target.value }))}
                placeholder="AI, LLM, Workshop"
                className={cmsInputClass}
              />
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium text-[var(--ink-primary)]">
                <input
                  type="checkbox"
                  checked={draft.isFeatured}
                  onChange={(e) => setDraft((prev) => ({ ...prev, isFeatured: e.target.checked }))}
                  className="h-4 w-4 rounded border-[var(--border-strong)] text-[var(--brand-teal)]"
                />
                <span>Đánh dấu sự kiện nổi bật trên Trang chủ</span>
              </label>
            </div>
          </div>

          {/* Dynamic QR Panel */}
          {draft.id ? (
            <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--brand-primary-soft)]/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-bold text-[var(--brand-primary-ink)]">
                    <QrCode className="h-4 w-4" aria-hidden="true" />
                    <span>Dynamic QR & Theo dõi lượt quét</span>
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    Đích QR cố định:{' '}
                    <code className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[var(--ink-primary)]">
                      /dang-ky/{draft.slug}
                    </code>{' '}
                    · Tổng lượt nhấn/quét:{' '}
                    <strong className="text-[var(--ink-primary)]">{draft.registrationClicks}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`/api/cms/events/${draft.id}/qr?format=png`}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--brand-primary)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--brand-teal)] hover:bg-[var(--brand-primary-soft)]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Tải QR PNG</span>
                  </a>
                  <a
                    href={`/api/cms/events/${draft.id}/qr?format=svg`}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Tải QR SVG</span>
                  </a>
                </div>
              </div>
            </div>
          ) : null}

          {/* Cover Image */}
          <ImageUploader
            label="Ảnh bìa / Poster sự kiện"
            folder="events"
            visibility={draft.visibility}
            value={draft.coverImageUrl}
            onChange={(coverImageUrl) => setDraft((prev) => ({ ...prev, coverImageUrl }))}
            hint="Ảnh tự động chuyển sang định dạng WebP và lưu theo đúng quyền Công khai / Nội bộ."
          />

          {/* Summary & Content Markdown */}
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                Tóm tắt ngắn
              </label>
              <textarea
                rows={2}
                value={draft.summary}
                onChange={(e) => setDraft((prev) => ({ ...prev, summary: e.target.value }))}
                placeholder="Mô tả ngắn gọn xuất hiện trên thẻ sự kiện..."
                className={cmsTextareaClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
                Nội dung chi tiết (Markdown & LaTeX)
              </label>
              <textarea
                rows={8}
                value={draft.contentMd}
                onChange={(e) => setDraft((prev) => ({ ...prev, contentMd: e.target.value }))}
                placeholder="## Giới thiệu&#10;Nội dung chi tiết hỗ trợ Markdown, bảng, code block và công thức $E = mc^2$..."
                className={`${cmsTextareaClass} font-mono text-xs`}
              />
            </div>
          </div>

          <EventSpeakersTimelineSection draft={draft} setDraft={setDraft} />

          <EventResourcesRecapSection
            draft={draft}
            setDraft={setDraft}
            pendingRecapImage={pendingRecapImage}
            setPendingRecapImage={setPendingRecapImage}
          />

          <div className="flex items-center justify-end gap-3 border-t border-[var(--border-hairline)] pt-4">
            <button
              type="submit"
              disabled={isSaving || isExistingUnready}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>
                {isHydrating
                  ? 'Đang tải chi tiết...'
                  : isSaving
                    ? 'Đang lưu...'
                    : draft.id
                      ? 'Cập nhật sự kiện'
                      : 'Tạo sự kiện'}
              </span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
