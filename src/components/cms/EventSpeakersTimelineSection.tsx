'use client';

import type { Dispatch, SetStateAction } from 'react';
import { Calendar, Plus } from 'lucide-react';
import { cmsInputClass } from '@/components/cms/cms-utils';
import type { EventDraft } from './event-draft';

type Props = {
  draft: EventDraft;
  setDraft: Dispatch<SetStateAction<EventDraft>>;
};

export function EventSpeakersTimelineSection({ draft, setDraft }: Props) {
  return (
    <>
      {/* Speakers */}
      <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[var(--ink-primary)]">Diễn giả ({draft.speakers.length})</h3>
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
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--brand-teal)] hover:border-[var(--brand-primary)]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Thêm diễn giả</span>
          </button>
        </div>

        {draft.speakers.map((speaker, idx) => (
          <div
            key={idx}
            className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">Diễn giả #{idx + 1}</span>
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    speakers: prev.speakers.filter((_, i) => i !== idx),
                  }))
                }
                className="text-xs font-medium text-[var(--status-danger)] hover:underline"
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
      <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--ink-primary)]">
            <Calendar className="h-4 w-4 text-[var(--brand-teal)]" aria-hidden="true" />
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
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--brand-teal)] hover:border-[var(--brand-primary)]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Thêm mốc</span>
          </button>
        </div>

        {draft.timeline.map((item, idx) => (
          <div
            key={idx}
            className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">Mốc #{idx + 1}</span>
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    timeline: prev.timeline.filter((_, i) => i !== idx),
                  }))
                }
                className="text-xs font-medium text-[var(--status-danger)] hover:underline"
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
    </>
  );
}
