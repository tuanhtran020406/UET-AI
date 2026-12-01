'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Download,
  ExternalLink,
  Plus,
  QrCode,
  Save,
  Trash2,
} from 'lucide-react';
import { ImageUploader } from '@/components/cms/ImageUploader';
import {
  cmsInputClass,
  cmsTextareaClass,
  fromDatetimeLocalValue,
  toDatetimeLocalValue,
  toSlug,
} from '@/components/cms/cms-utils';
import type {
  EventFormat,
  EventLifecycleStatus,
  EventRecord,
  EventResourceType,
  EventSpeaker,
  EventTimelineItem,
  EventVisibility,
} from '@/modules/events/types';

type EditableResource = {
  id?: string;
  title: string;
  resourceType: EventResourceType;
  url: string;
  visibility: EventVisibility;
  sortOrder: number;
};

type EventDraft = {
  id?: string;
  title: string;
  slug: string;
  summary: string;
  contentMd: string;
  coverImageUrl: string | null;
  visibility: EventVisibility;
  lifecycleStatus: EventLifecycleStatus;
  eventType: string;
  tagsText: string;
  startAt: string;
  endAt: string;
  format: EventFormat;
  location: string;
  registrationUrl: string;
  registrationClicks: number;
  speakers: EventSpeaker[];
  timeline: EventTimelineItem[];
  recapMd: string;
  recapGallery: string[];
  isFeatured: boolean;
  resources: EditableResource[];
};

function createEmptyEventDraft(): EventDraft {
  return {
    title: '',
    slug: '',
    summary: '',
    contentMd: '',
    coverImageUrl: null,
    visibility: 'public',
    lifecycleStatus: 'draft',
    eventType: 'workshop',
    tagsText: '',
    startAt: '',
    endAt: '',
    format: 'offline',
    location: '',
    registrationUrl: '',
    registrationClicks: 0,
    speakers: [],
    timeline: [],
    recapMd: '',
    recapGallery: [],
    isFeatured: false,
    resources: [],
  };
}

function eventRecordToDraft(event: EventRecord): EventDraft {
  return {
    id: event.id,
    title: event.title,
    slug: event.slug,
    summary: event.summary,
    contentMd: event.contentMd,
    coverImageUrl: event.coverImageUrl,
    visibility: event.visibility,
    lifecycleStatus: event.lifecycleStatus,
    eventType: event.eventType,
    tagsText: event.tags.join(', '),
    startAt: toDatetimeLocalValue(event.startAt),
    endAt: toDatetimeLocalValue(event.endAt),
    format: event.format,
    location: event.location ?? '',
    registrationUrl: event.registrationUrl ?? '',
    registrationClicks: event.registrationClicks,
    speakers: event.speakers.map((s) => ({
      name: s.name,
      role: s.role ?? '',
      organization: s.organization ?? '',
      bio: s.bio ?? '',
      avatarUrl: s.avatarUrl ?? null,
    })),
    timeline: event.timeline.map((t) => ({
      time: t.time,
      title: t.title,
      description: t.description ?? '',
    })),
    recapMd: event.recapMd ?? '',
    recapGallery: [...event.recapGallery],
    isFeatured: event.isFeatured,
    resources: (event.resources ?? []).map((r, idx) => ({
      id: r.id,
      title: r.title,
      resourceType: r.resourceType,
      url: r.url,
      visibility: r.visibility,
      sortOrder: r.sortOrder ?? idx,
    })),
  };
}

type EventEditorFormProps = {
  initialEvents: EventRecord[];
  initialHydratedEventId?: string | null;
};

const VISIBILITY_LABELS: Record<EventVisibility, string> = {
  public: 'Công khai',
  internal: 'Nội bộ',
};

const LIFECYCLE_LABELS: Record<EventLifecycleStatus, string> = {
  draft: 'Nháp',
  open: 'Đang mở',
  ended: 'Đã kết thúc',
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
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#1E293B]">
              Danh sách sự kiện ({events.length})
            </h2>
            <button
              type="button"
              onClick={startNewEvent}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0284C7] px-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#0369A1]"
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
                      ? 'border-[#0284C7] bg-[#E0F2FE]/50'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-sky-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="line-clamp-2 text-sm font-semibold text-[#1E293B]">
                      {event.title}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="rounded-full bg-white px-2 py-0.5 font-medium text-[#475569] ring-1 ring-[#E2E8F0]">
                      {VISIBILITY_LABELS[event.visibility]}
                    </span>
                    <span className="rounded-full bg-white px-2 py-0.5 font-medium text-[#0369A1] ring-1 ring-[#E2E8F0]">
                      {LIFECYCLE_LABELS[event.lifecycleStatus]}
                    </span>
                    <span className="text-[#475569]">· {event.registrationClicks} lượt QR</span>
                  </div>
                </button>
              );
            })}
            {filteredEvents.length === 0 ? (
              <p className="py-4 text-center text-sm text-[#475569]">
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
          className="space-y-6 rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
            <div>
              <h2 className="text-lg font-bold text-[#1E293B]">
                {draft.id ? 'Chỉnh sửa sự kiện' : 'Tạo sự kiện mới'}
              </h2>
              <p className="text-xs text-[#475569]">
                Hỗ trợ Markdown + LaTeX ($...$), Dynamic QR và phân tách ảnh Public/Internal.
              </p>
            </div>
            {draft.id ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>{isDeleting ? 'Đang xóa...' : 'Xóa sự kiện'}</span>
              </button>
            ) : null}
          </div>

          {isHydrating ? (
            <div className="rounded-xl border border-sky-200 bg-[#E0F2FE]/60 px-4 py-3 text-sm font-medium text-[#0369A1]">
              Đang tải chi tiết sự kiện &amp; tài nguyên Drive...
            </div>
          ) : null}

          {hydrateError && draft.id ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
            >
              <span>{hydrateError}</span>
              <button
                type="button"
                onClick={() => void hydrateEventDetail(draft.id!)}
                className="min-h-[36px] rounded-lg border border-red-300 bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-100"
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
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              {feedback.message}
            </div>
          ) : null}

          {/* Core metadata */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-sm font-semibold text-[#1E293B]">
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
              <label className="mb-1 block text-sm font-semibold text-[#1E293B]">Slug URL *</label>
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
                  className="min-h-[44px] shrink-0 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#475569] hover:text-[#1E293B]"
                >
                  Tạo slug
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-[#1E293B]">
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
              <label className="mb-1 block text-sm font-semibold text-[#1E293B]">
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
              <label className="mb-1 block text-sm font-semibold text-[#1E293B]">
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
              <label className="mb-1 block text-sm font-semibold text-[#1E293B]">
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
              <label className="mb-1 block text-sm font-semibold text-[#1E293B]">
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
              <label className="mb-1 block text-sm font-semibold text-[#1E293B]">Hình thức</label>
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
              <label className="mb-1 block text-sm font-semibold text-[#1E293B]">Địa điểm</label>
              <input
                type="text"
                value={draft.location}
                onChange={(e) => setDraft((prev) => ({ ...prev, location: e.target.value }))}
                placeholder="VD: Giảng đường G2, UET - VNU"
                className={cmsInputClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-sm font-semibold text-[#1E293B]">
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
              <label className="mb-1 block text-sm font-semibold text-[#1E293B]">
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
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium text-[#1E293B]">
                <input
                  type="checkbox"
                  checked={draft.isFeatured}
                  onChange={(e) => setDraft((prev) => ({ ...prev, isFeatured: e.target.checked }))}
                  className="h-4 w-4 rounded border-[#CBD5E1] text-[#0284C7]"
                />
                <span>Đánh dấu sự kiện nổi bật trên Trang chủ</span>
              </label>
            </div>
          </div>

          {/* Dynamic QR Panel */}
          {draft.id ? (
            <div className="rounded-2xl border border-sky-200 bg-[#E0F2FE]/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#0369A1]">
                    <QrCode className="h-4 w-4" aria-hidden="true" />
                    <span>Dynamic QR & Theo dõi lượt quét</span>
                  </div>
                  <p className="text-xs text-[#475569]">
                    Đích QR cố định:{' '}
                    <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[#1E293B]">
                      /dang-ky/{draft.slug}
                    </code>{' '}
                    · Tổng lượt nhấn/quét:{' '}
                    <strong className="text-[#1E293B]">{draft.registrationClicks}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`/api/cms/events/${draft.id}/qr?format=png`}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#0284C7] bg-white px-3.5 text-xs font-semibold text-[#0284C7] hover:bg-[#E0F2FE]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Tải QR PNG</span>
                  </a>
                  <a
                    href={`/api/cms/events/${draft.id}/qr?format=svg`}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0284C7] px-3.5 text-xs font-semibold text-white hover:bg-[#0369A1]"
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
              <label className="mb-1 block text-sm font-semibold text-[#1E293B]">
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
              <label className="mb-1 block text-sm font-semibold text-[#1E293B]">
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

          {/* Speakers */}
          <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#1E293B]">Diễn giả ({draft.speakers.length})</h3>
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    speakers: [
                      ...prev.speakers,
                      { name: '', role: '', organization: '', bio: '', avatarUrl: null },
                    ],
                  }))
                }
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0284C7] hover:border-[#0284C7]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Thêm diễn giả</span>
              </button>
            </div>

            {draft.speakers.map((speaker, idx) => (
              <div
                key={idx}
                className="space-y-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#475569]">Diễn giả #{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        speakers: prev.speakers.filter((_, i) => i !== idx),
                      }))
                    }
                    className="text-xs font-medium text-red-600 hover:underline"
                  >
                    Xóa
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    value={speaker.name}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        speakers: prev.speakers.map((s, i) =>
                          i === idx ? { ...s, name: e.target.value } : s,
                        ),
                      }))
                    }
                    placeholder="Họ tên *"
                    className={cmsInputClass}
                  />
                  <input
                    type="text"
                    value={speaker.role ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        speakers: prev.speakers.map((s, i) =>
                          i === idx ? { ...s, role: e.target.value } : s,
                        ),
                      }))
                    }
                    placeholder="Chức danh"
                    className={cmsInputClass}
                  />
                  <input
                    type="text"
                    value={speaker.organization ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        speakers: prev.speakers.map((s, i) =>
                          i === idx ? { ...s, organization: e.target.value } : s,
                        ),
                      }))
                    }
                    placeholder="Đơn vị / Công ty"
                    className={cmsInputClass}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Timeline */}
          <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-bold text-[#1E293B]">
                <Calendar className="h-4 w-4 text-[#0284C7]" aria-hidden="true" />
                <span>Lịch trình (Timeline) ({draft.timeline.length})</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    timeline: [...prev.timeline, { time: '', title: '', description: '' }],
                  }))
                }
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0284C7] hover:border-[#0284C7]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Thêm mốc</span>
              </button>
            </div>

            {draft.timeline.map((item, idx) => (
              <div
                key={idx}
                className="space-y-2 rounded-xl border border-[#E2E8F0] bg-white p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#475569]">Mốc #{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        timeline: prev.timeline.filter((_, i) => i !== idx),
                      }))
                    }
                    className="text-xs font-medium text-red-600 hover:underline"
                  >
                    Xóa
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={item.time}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        timeline: prev.timeline.map((t, i) =>
                          i === idx ? { ...t, time: e.target.value } : t,
                        ),
                      }))
                    }
                    placeholder="VD: 18:30 - 19:00"
                    className={cmsInputClass}
                  />
                  <input
                    type="text"
                    value={item.title}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        timeline: prev.timeline.map((t, i) =>
                          i === idx ? { ...t, title: e.target.value } : t,
                        ),
                      }))
                    }
                    placeholder="Nội dung chính *"
                    className={`${cmsInputClass} sm:col-span-2`}
                  />
                </div>
                <input
                  type="text"
                  value={item.description ?? ''}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      timeline: prev.timeline.map((t, i) =>
                        i === idx ? { ...t, description: e.target.value } : t,
                      ),
                    }))
                  }
                  placeholder="Mô tả thêm (tùy chọn)"
                  className={cmsInputClass}
                />
              </div>
            ))}
          </div>

          {/* Recap Markdown & Gallery */}
          <div className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <h3 className="text-sm font-bold text-[#1E293B]">Tổng kết sau sự kiện (Recap)</h3>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#475569]">
                Nội dung Recap (Markdown)
              </label>
              <textarea
                rows={4}
                value={draft.recapMd}
                onChange={(e) => setDraft((prev) => ({ ...prev, recapMd: e.target.value }))}
                placeholder="Ghi chú tổng kết, điểm nhấn sau khi sự kiện kết thúc..."
                className={cmsTextareaClass}
              />
            </div>

            <div className="space-y-2">
              <ImageUploader
                label="Thêm ảnh vào thư viện Recap"
                folder="recaps"
                visibility={draft.visibility}
                value={pendingRecapImage}
                onChange={(stored) => {
                  if (stored) {
                    setDraft((prev) => ({
                      ...prev,
                      recapGallery: [...prev.recapGallery, stored],
                    }));
                  }
                  setPendingRecapImage(null);
                }}
              />

              {draft.recapGallery.length > 0 ? (
                <div className="space-y-1.5 pt-2">
                  <p className="text-xs font-semibold text-[#475569]">
                    Ảnh đã thêm ({draft.recapGallery.length}):
                  </p>
                  <ul className="space-y-1.5">
                    {draft.recapGallery.map((imgRef, idx) => (
                      <li
                        key={`${imgRef}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                      >
                        <span className="truncate font-mono text-[#1E293B]">{imgRef}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              recapGallery: prev.recapGallery.filter((_, i) => i !== idx),
                            }))
                          }
                          className="shrink-0 font-medium text-red-600 hover:underline"
                        >
                          Xóa
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </div>

          {/* Drive Resources */}
          <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-bold text-[#1E293B]">
                <ExternalLink className="h-4 w-4 text-[#0284C7]" aria-hidden="true" />
                <span>Tài nguyên Google Drive / Liên kết ({draft.resources.length})</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    resources: [
                      ...prev.resources,
                      {
                        title: '',
                        resourceType: 'slides',
                        url: '',
                        visibility: prev.visibility,
                        sortOrder: prev.resources.length,
                      },
                    ],
                  }))
                }
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0284C7] hover:border-[#0284C7]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Thêm tài nguyên</span>
              </button>
            </div>

            {draft.resources.map((res, idx) => (
              <div
                key={idx}
                className="space-y-2.5 rounded-xl border border-[#E2E8F0] bg-white p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#475569]">Tài nguyên #{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        resources: prev.resources.filter((_, i) => i !== idx),
                      }))
                    }
                    className="text-xs font-medium text-red-600 hover:underline"
                  >
                    Xóa
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    value={res.title}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        resources: prev.resources.map((item, i) =>
                          i === idx ? { ...item, title: e.target.value } : item,
                        ),
                      }))
                    }
                    placeholder="Tên tài liệu (VD: Slide bài giảng) *"
                    className={cmsInputClass}
                  />
                  <input
                    type="url"
                    value={res.url}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        resources: prev.resources.map((item, i) =>
                          i === idx ? { ...item, url: e.target.value } : item,
                        ),
                      }))
                    }
                    placeholder="https://drive.google.com/..."
                    className={cmsInputClass}
                  />
                  <select
                    value={res.resourceType}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        resources: prev.resources.map((item, i) =>
                          i === idx
                            ? { ...item, resourceType: e.target.value as EventResourceType }
                            : item,
                        ),
                      }))
                    }
                    className={cmsInputClass}
                  >
                    <option value="slides">Slide</option>
                    <option value="photos">Ảnh</option>
                    <option value="video">Video</option>
                    <option value="document">Tài liệu</option>
                    <option value="dataset">Dataset</option>
                    <option value="other">Khác</option>
                  </select>
                  <select
                    value={res.visibility}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        resources: prev.resources.map((item, i) =>
                          i === idx
                            ? { ...item, visibility: e.target.value as EventVisibility }
                            : item,
                        ),
                      }))
                    }
                    className={cmsInputClass}
                  >
                    <option value="public">Công khai (Public)</option>
                    <option value="internal">Chỉ thành viên (Internal)</option>
                  </select>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#E2E8F0] pt-4">
            <button
              type="submit"
              disabled={isSaving || isExistingUnready}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0284C7] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0369A1] disabled:opacity-60"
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
