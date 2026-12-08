'use client';

import type { Dispatch, SetStateAction } from 'react';
import { ExternalLink, Plus } from 'lucide-react';
import { ImageUploader } from '@/components/cms/ImageUploader';
import { cmsInputClass, cmsTextareaClass } from '@/components/cms/cms-utils';
import type { EventResourceType, EventVisibility } from '@/modules/events/types';
import type { EventDraft } from './event-draft';

type Props = {
  draft: EventDraft;
  setDraft: Dispatch<SetStateAction<EventDraft>>;
  pendingRecapImage: string | null;
  setPendingRecapImage: Dispatch<SetStateAction<string | null>>;
};

export function EventResourcesRecapSection({
  draft,
  setDraft,
  pendingRecapImage,
  setPendingRecapImage,
}: Props) {
  return (
    <>
      {/* Recap Markdown & Gallery */}
      <div className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
        <h3 className="text-sm font-bold text-[var(--ink-primary)]">Tổng kết sau sự kiện (Recap)</h3>
        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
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
              <p className="text-xs font-semibold text-[var(--ink-secondary)]">
                Ảnh đã thêm ({draft.recapGallery.length}):
              </p>
              <ul className="space-y-1.5">
                {draft.recapGallery.map((imgRef, idx) => (
                  <li
                    key={`${imgRef}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                  >
                    <span className="truncate font-mono text-[var(--ink-primary)]">{imgRef}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          recapGallery: prev.recapGallery.filter((_, i) => i !== idx),
                        }))
                      }
                      className="shrink-0 font-medium text-[var(--status-danger)] hover:underline"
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
      <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--ink-primary)]">
            <ExternalLink className="h-4 w-4 text-[var(--brand-teal)]" aria-hidden="true" />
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
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--brand-teal)] hover:border-[var(--brand-primary)]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Thêm tài nguyên</span>
          </button>
        </div>

        {draft.resources.map((res, idx) => (
          <div
            key={idx}
            className="space-y-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">Tài nguyên #{idx + 1}</span>
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    resources: prev.resources.filter((_, i) => i !== idx),
                  }))
                }
                className="text-xs font-medium text-[var(--status-danger)] hover:underline"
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
    </>
  );
}
