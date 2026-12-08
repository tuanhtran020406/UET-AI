'use client';

import type { Dispatch, FormEvent, SetStateAction } from 'react';
import { Plus, Save } from 'lucide-react';
import { cmsInputClass, cmsTextareaClass } from '@/components/cms/cms-utils';
import type { ClubSettingsRecord } from '@/modules/club/schemas';

type Props = {
  settings: ClubSettingsRecord;
  setSettings: Dispatch<SetStateAction<ClubSettingsRecord>>;
  isBusy: boolean;
  onSubmit: (e: FormEvent) => Promise<void>;
};

export function GeneralClubSettingsTab({
  settings,
  setSettings,
  isBusy,
  onSubmit,
}: Props) {
  return (
    <form
      onSubmit={onSubmit}
      className="space-y-6 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
    >
      <div className="grid grid-cols-1 gap-4">
        <div>
          <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
            Hero Tagline *
          </label>
          <input
            type="text"
            required
            value={settings.heroTagline}
            onChange={(e) => setSettings((p) => ({ ...p, heroTagline: e.target.value }))}
            className={cmsInputClass}
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
            Sứ mệnh CLB (Mission) *
          </label>
          <textarea
            rows={3}
            required
            value={settings.missionText}
            onChange={(e) => setSettings((p) => ({ ...p, missionText: e.target.value }))}
            className={cmsTextareaClass}
          />
        </div>
      </div>

      {/* Recruitment Banner */}
      <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
        <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-bold text-[var(--ink-primary)]">
          <input
            type="checkbox"
            checked={settings.recruitmentEnabled}
            onChange={(e) =>
              setSettings((p) => ({ ...p, recruitmentEnabled: e.target.checked }))
            }
            className="h-4 w-4 rounded border-[var(--border-strong)] text-[var(--brand-teal)]"
          />
          <span>Bật Banner Tuyển thành viên trên Trang chủ</span>
        </label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            type="text"
            value={settings.recruitmentTitle ?? ''}
            onChange={(e) => setSettings((p) => ({ ...p, recruitmentTitle: e.target.value }))}
            placeholder="Tiêu đề tuyển thành viên"
            className={cmsInputClass}
          />
          <input
            type="text"
            value={settings.recruitmentUrl ?? ''}
            onChange={(e) => setSettings((p) => ({ ...p, recruitmentUrl: e.target.value }))}
            placeholder="https://... hoặc /su-kien/..."
            className={cmsInputClass}
          />
        </div>
      </div>

      {/* Pillars */}
      <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[var(--ink-primary)]">
            Các trụ cột hoạt động ({settings.pillars.length})
          </h3>
          <button
            type="button"
            onClick={() =>
              setSettings((p) => ({
                ...p,
                pillars: [...p.pillars, { title: '', subtitle: '', description: '' }],
              }))
            }
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--brand-teal)]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Thêm trụ cột</span>
          </button>
        </div>
        {settings.pillars.map((pillar, idx) => (
          <div key={idx} className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
            <div className="flex justify-between">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">Trụ cột #{idx + 1}</span>
              <button
                type="button"
                onClick={() =>
                  setSettings((p) => ({
                    ...p,
                    pillars: p.pillars.filter((_, i) => i !== idx),
                  }))
                }
                className="text-xs font-medium text-[var(--status-danger)] hover:underline"
              >
                Xóa
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={pillar.title}
                onChange={(e) =>
                  setSettings((p) => ({
                    ...p,
                    pillars: p.pillars.map((item, i) =>
                      i === idx ? { ...item, title: e.target.value } : item,
                    ),
                  }))
                }
                placeholder="Tên trụ cột *"
                className={cmsInputClass}
              />
              <input
                type="text"
                value={pillar.subtitle ?? ''}
                onChange={(e) =>
                  setSettings((p) => ({
                    ...p,
                    pillars: p.pillars.map((item, i) =>
                      i === idx ? { ...item, subtitle: e.target.value } : item,
                    ),
                  }))
                }
                placeholder="Phụ đề"
                className={cmsInputClass}
              />
            </div>
            <textarea
              rows={2}
              value={pillar.description}
              onChange={(e) =>
                setSettings((p) => ({
                  ...p,
                  pillars: p.pillars.map((item, i) =>
                    i === idx ? { ...item, description: e.target.value } : item,
                  ),
                }))
              }
              placeholder="Mô tả trụ cột *"
              className={cmsTextareaClass}
            />
          </div>
        ))}
      </div>

      {/* Stats */}
      <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[var(--ink-primary)]">
            Chỉ số nổi bật ({settings.stats.length})
          </h3>
          <button
            type="button"
            onClick={() =>
              setSettings((p) => ({
                ...p,
                stats: [...p.stats, { label: '', value: '', description: '' }],
              }))
            }
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--brand-teal)]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Thêm chỉ số</span>
          </button>
        </div>
        {settings.stats.map((stat, idx) => (
          <div key={idx} className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 sm:grid-cols-4">
            <input
              type="text"
              value={stat.value}
              onChange={(e) =>
                setSettings((p) => ({
                  ...p,
                  stats: p.stats.map((s, i) => (i === idx ? { ...s, value: e.target.value } : s)),
                }))
              }
              placeholder="Giá trị (VD: 50+)"
              className={cmsInputClass}
            />
            <input
              type="text"
              value={stat.label}
              onChange={(e) =>
                setSettings((p) => ({
                  ...p,
                  stats: p.stats.map((s, i) => (i === idx ? { ...s, label: e.target.value } : s)),
                }))
              }
              placeholder="Nhãn *"
              className={cmsInputClass}
            />
            <input
              type="text"
              value={stat.description ?? ''}
              onChange={(e) =>
                setSettings((p) => ({
                  ...p,
                  stats: p.stats.map((s, i) =>
                    i === idx ? { ...s, description: e.target.value } : s,
                  ),
                }))
              }
              placeholder="Mô tả"
              className={cmsInputClass}
            />
            <button
              type="button"
              onClick={() =>
                setSettings((p) => ({ ...p, stats: p.stats.filter((_, i) => i !== idx) }))
              }
              className="min-h-[44px] rounded-xl border border-[var(--status-danger)]/30 px-3 text-xs font-semibold text-[var(--status-danger)] hover:bg-[var(--status-danger-soft)]"
            >
              Xóa
            </button>
          </div>
        ))}
      </div>

      {/* Partnership Models */}
      <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[var(--ink-primary)]">
            Mô hình hợp tác đối tác ({settings.partnershipModels.length})
          </h3>
          <button
            type="button"
            onClick={() =>
              setSettings((p) => ({
                ...p,
                partnershipModels: [...p.partnershipModels, { title: '', description: '' }],
              }))
            }
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--brand-teal)]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Thêm mô hình</span>
          </button>
        </div>
        {settings.partnershipModels.map((model, idx) => (
          <div key={idx} className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
            <div className="flex justify-between">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">Mô hình #{idx + 1}</span>
              <button
                type="button"
                onClick={() =>
                  setSettings((p) => ({
                    ...p,
                    partnershipModels: p.partnershipModels.filter((_, i) => i !== idx),
                  }))
                }
                className="text-xs font-medium text-[var(--status-danger)] hover:underline"
              >
                Xóa
              </button>
            </div>
            <input
              type="text"
              value={model.title}
              onChange={(e) =>
                setSettings((p) => ({
                  ...p,
                  partnershipModels: p.partnershipModels.map((m, i) =>
                    i === idx ? { ...m, title: e.target.value } : m,
                  ),
                }))
              }
              placeholder="Tiêu đề mô hình *"
              className={cmsInputClass}
            />
            <textarea
              rows={2}
              value={model.description}
              onChange={(e) =>
                setSettings((p) => ({
                  ...p,
                  partnershipModels: p.partnershipModels.map((m, i) =>
                    i === idx ? { ...m, description: e.target.value } : m,
                  ),
                }))
              }
              placeholder="Mô tả chi tiết *"
              className={cmsTextareaClass}
            />
          </div>
        ))}
      </div>

      {/* Contact & Social */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
            Email liên hệ
          </label>
          <input
            type="email"
            value={settings.contactEmail ?? ''}
            onChange={(e) => setSettings((p) => ({ ...p, contactEmail: e.target.value }))}
            className={cmsInputClass}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
            Đơn vị chủ quản
          </label>
          <input
            type="text"
            value={settings.governingUnitText ?? ''}
            onChange={(e) => setSettings((p) => ({ ...p, governingUnitText: e.target.value }))}
            className={cmsInputClass}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">Địa chỉ</label>
          <input
            type="text"
            value={settings.addressText ?? ''}
            onChange={(e) => setSettings((p) => ({ ...p, addressText: e.target.value }))}
            className={cmsInputClass}
          />
        </div>
        <input
          type="url"
          value={settings.facebookUrl ?? ''}
          onChange={(e) => setSettings((p) => ({ ...p, facebookUrl: e.target.value }))}
          placeholder="Facebook URL (https://...)"
          className={cmsInputClass}
        />
        <input
          type="url"
          value={settings.githubUrl ?? ''}
          onChange={(e) => setSettings((p) => ({ ...p, githubUrl: e.target.value }))}
          placeholder="GitHub URL (https://...)"
          className={cmsInputClass}
        />
        <input
          type="url"
          value={settings.linkedinUrl ?? ''}
          onChange={(e) => setSettings((p) => ({ ...p, linkedinUrl: e.target.value }))}
          placeholder="LinkedIn URL (https://...)"
          className={cmsInputClass}
        />
        <input
          type="url"
          value={settings.youtubeUrl ?? ''}
          onChange={(e) => setSettings((p) => ({ ...p, youtubeUrl: e.target.value }))}
          placeholder="YouTube URL (https://...)"
          className={cmsInputClass}
        />
      </div>

      <div className="flex justify-end border-t border-[var(--border-hairline)] pt-4">
        <button
          type="submit"
          disabled={isBusy}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          <span>{isBusy ? 'Đang lưu...' : 'Lưu cấu hình CLB'}</span>
        </button>
      </div>
    </form>
  );
}
