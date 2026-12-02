'use client';

import { useState } from 'react';
import { Building2, HelpCircle, Plus, Save, Settings, Trash2, Users } from 'lucide-react';
import { ImageUploader } from '@/components/cms/ImageUploader';
import { cmsInputClass, cmsTextareaClass } from '@/components/cms/cms-utils';
import { DEPARTMENT_NAME_SUGGESTIONS } from '@/modules/club/org-structure';
import type {
  ClubFaqRecord,
  ClubOrgGroupType,
  ClubOrgMemberRecord,
  ClubSettingsRecord,
  PartnerRecord,
} from '@/modules/club/schemas';

type ClubConfigManagerProps = {
  initialSettings: ClubSettingsRecord;
  initialOrgMembers: ClubOrgMemberRecord[];
  initialFaqs: ClubFaqRecord[];
  initialPartners: PartnerRecord[];
};

type ConfigTab = 'settings' | 'org' | 'faqs' | 'partners';

const ORG_GROUP_LABELS: Record<ClubOrgGroupType, string> = {
  bcn: 'Ban Chủ Nhiệm (BCN)',
  department: 'Ban Truyền Thông / Ban Thành Viên',
  advisor: 'Ban Cố vấn',
};

/**
 * Tabbed CMS manager for Club Settings, Org Chart Members, FAQs, and Partners.
 */
export function ClubConfigManager({
  initialSettings,
  initialOrgMembers,
  initialFaqs,
  initialPartners,
}: ClubConfigManagerProps) {
  const [activeTab, setActiveTab] = useState<ConfigTab>('settings');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [isBusy, setIsBusy] = useState(false);

  // Settings state
  const [settings, setSettings] = useState<ClubSettingsRecord>(initialSettings);

  // Org members state
  const [orgMembers, setOrgMembers] = useState<ClubOrgMemberRecord[]>(initialOrgMembers);
  const [orgForm, setOrgForm] = useState<Omit<ClubOrgMemberRecord, 'id'> & { id?: string }>({
    fullName: '',
    roleTitle: '',
    groupType: 'bcn',
    departmentName: '',
    avatarUrl: null,
    bio: '',
    sortOrder: initialOrgMembers.length,
    isActive: true,
  });

  // FAQs state
  const [faqs, setFaqs] = useState<ClubFaqRecord[]>(initialFaqs);
  const [faqForm, setFaqForm] = useState<Omit<ClubFaqRecord, 'id'> & { id?: string }>({
    question: '',
    answerMd: '',
    sortOrder: initialFaqs.length,
    isPublished: true,
  });

  // Partners state
  const [partners, setPartners] = useState<PartnerRecord[]>(initialPartners);
  const [partnerForm, setPartnerForm] = useState<Omit<PartnerRecord, 'id'> & { id?: string }>({
    name: '',
    partnerType: 'enterprise',
    logoUrl: null,
    websiteUrl: '',
    description: '',
    sortOrder: initialPartners.length,
    isActive: true,
  });

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setIsBusy(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/cms/club-settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          heroTagline: settings.heroTagline,
          missionText: settings.missionText,
          pillars: settings.pillars,
          stats: settings.stats,
          recruitmentEnabled: settings.recruitmentEnabled,
          recruitmentTitle: settings.recruitmentTitle || null,
          recruitmentUrl: settings.recruitmentUrl || null,
          contactEmail: settings.contactEmail || null,
          facebookUrl: settings.facebookUrl || null,
          githubUrl: settings.githubUrl || null,
          linkedinUrl: settings.linkedinUrl || null,
          youtubeUrl: settings.youtubeUrl || null,
          addressText: settings.addressText || null,
          governingUnitText: settings.governingUnitText || null,
          partnershipModels: settings.partnershipModels,
        }),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        settings?: ClubSettingsRecord;
        error?: string;
      };
      if (!response.ok || !result.ok || !result.settings) {
        setFeedback({ type: 'error', message: result.error ?? 'Không thể cập nhật cấu hình CLB.' });
        return;
      }
      setSettings(result.settings);
      setFeedback({ type: 'success', message: 'Đã lưu cấu hình CLB thành công.' });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi lưu cấu hình CLB.' });
    } finally {
      setIsBusy(false);
    }
  }

  async function submitCollectionItem<T extends { id: string }>(
    baseEndpoint: string,
    itemKey: string,
    payload: Record<string, unknown>,
    id: string | undefined,
    onSaved: (saved: T) => void,
    successMsg: string,
  ) {
    setIsBusy(true);
    setFeedback(null);
    try {
      const response = await fetch(id ? `${baseEndpoint}/${id}` : baseEndpoint, {
        method: id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as Record<string, unknown>;
      const saved = result[itemKey] as T | undefined;
      if (!response.ok || !result.ok || !saved) {
        setFeedback({
          type: 'error',
          message: typeof result.error === 'string' ? result.error : 'Không thể lưu dữ liệu.',
        });
        return;
      }
      onSaved(saved);
      setFeedback({ type: 'success', message: successMsg });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối máy chủ.' });
    } finally {
      setIsBusy(false);
    }
  }

  async function deleteCollectionItem(
    baseEndpoint: string,
    id: string,
    onDeleted: () => void,
    label: string,
  ) {
    if (!window.confirm(`Xác nhận xóa ${label}?`)) return;
    setIsBusy(true);
    setFeedback(null);
    try {
      const response = await fetch(`${baseEndpoint}/${id}`, { method: 'DELETE' });
      const result = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) {
        setFeedback({ type: 'error', message: result.error ?? 'Không thể xóa mục này.' });
        return;
      }
      onDeleted();
      setFeedback({ type: 'success', message: `Đã xóa ${label}.` });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi xóa dữ liệu.' });
    } finally {
      setIsBusy(false);
    }
  }

  const tabs: Array<{ id: ConfigTab; label: string; icon: typeof Settings }> = [
    { id: 'settings', label: 'Thông tin & Tuyển thành viên', icon: Settings },
    { id: 'org', label: `Cơ cấu tổ chức (${orgMembers.length})`, icon: Users },
    { id: 'faqs', label: `FAQ (${faqs.length})`, icon: HelpCircle },
    { id: 'partners', label: `Đối tác (${partners.length})`, icon: Building2 },
  ];

  return (
    <div className="space-y-6">
      {/* Tabs */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-[#E2E8F0] bg-white p-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setFeedback(null);
              }}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
                active
                  ? 'bg-[#0284C7] text-white'
                  : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#1E293B]'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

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

      {/* Tab 1: Club Settings */}
      {activeTab === 'settings' ? (
        <form
          onSubmit={saveSettings}
          className="space-y-6 rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6"
        >
          <div className="grid grid-cols-1 gap-4">
            <div>
              <label className="mb-1 block text-sm font-semibold text-[#1E293B]">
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
              <label className="mb-1 block text-sm font-semibold text-[#1E293B]">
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
          <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-bold text-[#1E293B]">
              <input
                type="checkbox"
                checked={settings.recruitmentEnabled}
                onChange={(e) =>
                  setSettings((p) => ({ ...p, recruitmentEnabled: e.target.checked }))
                }
                className="h-4 w-4 rounded border-[#CBD5E1] text-[#0284C7]"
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
          <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1E293B]">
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
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0284C7]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Thêm trụ cột</span>
              </button>
            </div>
            {settings.pillars.map((pillar, idx) => (
              <div key={idx} className="space-y-2 rounded-xl border border-[#E2E8F0] bg-white p-3">
                <div className="flex justify-between">
                  <span className="text-xs font-semibold text-[#475569]">Trụ cột #{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setSettings((p) => ({
                        ...p,
                        pillars: p.pillars.filter((_, i) => i !== idx),
                      }))
                    }
                    className="text-xs font-medium text-red-600 hover:underline"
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
          <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1E293B]">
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
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0284C7]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Thêm chỉ số</span>
              </button>
            </div>
            {settings.stats.map((stat, idx) => (
              <div key={idx} className="grid grid-cols-1 gap-2 rounded-xl border border-[#E2E8F0] bg-white p-3 sm:grid-cols-4">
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
                  className="min-h-[44px] rounded-xl border border-red-200 px-3 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  Xóa
                </button>
              </div>
            ))}
          </div>

          {/* Partnership Models */}
          <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1E293B]">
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
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0284C7]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Thêm mô hình</span>
              </button>
            </div>
            {settings.partnershipModels.map((model, idx) => (
              <div key={idx} className="space-y-2 rounded-xl border border-[#E2E8F0] bg-white p-3">
                <div className="flex justify-between">
                  <span className="text-xs font-semibold text-[#475569]">Mô hình #{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setSettings((p) => ({
                        ...p,
                        partnershipModels: p.partnershipModels.filter((_, i) => i !== idx),
                      }))
                    }
                    className="text-xs font-medium text-red-600 hover:underline"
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
              <label className="mb-1 block text-xs font-semibold text-[#475569]">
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
              <label className="mb-1 block text-xs font-semibold text-[#475569]">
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
              <label className="mb-1 block text-xs font-semibold text-[#475569]">Địa chỉ</label>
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

          <div className="flex justify-end border-t border-[#E2E8F0] pt-4">
            <button
              type="submit"
              disabled={isBusy}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0284C7] px-5 text-sm font-semibold text-white hover:bg-[#0369A1] disabled:opacity-60"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{isBusy ? 'Đang lưu...' : 'Lưu cấu hình CLB'}</span>
            </button>
          </div>
        </form>
      ) : null}

      {/* Tab 2: Org Members */}
      {activeTab === 'org' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-2 rounded-2xl border border-[#E2E8F0] bg-white p-4 lg:col-span-5">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1E293B]">Nhân sự hiển thị (/gioi-thieu)</h3>
              <button
                type="button"
                onClick={() =>
                  setOrgForm({
                    fullName: '',
                    roleTitle: '',
                    groupType: 'bcn',
                    departmentName: '',
                    avatarUrl: null,
                    bio: '',
                    sortOrder: orgMembers.length,
                    isActive: true,
                  })
                }
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#0284C7] px-3 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Thêm</span>
              </button>
            </div>
            {orgMembers.map((member) => (
              <div
                key={member.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3"
              >
                <button
                  type="button"
                  onClick={() => setOrgForm(member)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate text-sm font-semibold text-[#1E293B]">{member.fullName}</p>
                  <p className="truncate text-xs text-[#475569]">
                    {member.roleTitle} · {ORG_GROUP_LABELS[member.groupType]}
                  </p>
                </button>
                <button
                  type="button"
                  aria-label={`Xóa ${member.fullName}`}
                  onClick={() =>
                    deleteCollectionItem(
                      '/api/cms/org-members',
                      member.id,
                      () => {
                        setOrgMembers((prev) => prev.filter((item) => item.id !== member.id));
                        if (orgForm.id === member.id) {
                          setOrgForm({
                            fullName: '',
                            roleTitle: '',
                            groupType: 'bcn',
                            departmentName: '',
                            avatarUrl: null,
                            bio: '',
                            sortOrder: Math.max(0, orgMembers.length - 1),
                            isActive: true,
                          });
                        }
                      },
                      member.fullName,
                    )
                  }
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitCollectionItem<ClubOrgMemberRecord>(
                '/api/cms/org-members',
                'orgMember',
                {
                  fullName: orgForm.fullName.trim(),
                  roleTitle: orgForm.roleTitle.trim(),
                  groupType: orgForm.groupType,
                  departmentName: orgForm.departmentName?.trim() || null,
                  avatarUrl: orgForm.avatarUrl,
                  bio: orgForm.bio?.trim() || null,
                  sortOrder: Number(orgForm.sortOrder) || 0,
                  isActive: orgForm.isActive,
                },
                orgForm.id,
                (saved) => {
                  setOrgMembers((prev) =>
                    prev.some((m) => m.id === saved.id)
                      ? prev.map((m) => (m.id === saved.id ? saved : m))
                      : [...prev, saved],
                  );
                  setOrgForm(saved);
                },
                'Đã lưu nhân sự cơ cấu tổ chức.',
              );
            }}
            className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 lg:col-span-7"
          >
            <h3 className="text-base font-bold text-[#1E293B]">
              {orgForm.id ? 'Chỉnh sửa nhân sự' : 'Thêm nhân sự mới'}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                value={orgForm.fullName}
                onChange={(e) => setOrgForm((p) => ({ ...p, fullName: e.target.value }))}
                placeholder="Họ và tên *"
                className={cmsInputClass}
              />
              <input
                type="text"
                required
                value={orgForm.roleTitle}
                onChange={(e) => setOrgForm((p) => ({ ...p, roleTitle: e.target.value }))}
                placeholder="Chức danh *"
                className={cmsInputClass}
              />
              <select
                value={orgForm.groupType}
                onChange={(e) =>
                  setOrgForm((p) => ({ ...p, groupType: e.target.value as ClubOrgGroupType }))
                }
                className={cmsInputClass}
              >
                <option value="bcn">Ban Chủ Nhiệm (BCN)</option>
                <option value="department">Ban Truyền Thông / Ban Thành Viên</option>
                <option value="advisor">Ban Cố vấn</option>
              </select>
              <div>
                <input
                  type="text"
                  list="org-department-suggestions"
                  value={orgForm.departmentName ?? ''}
                  onChange={(e) => setOrgForm((p) => ({ ...p, departmentName: e.target.value }))}
                  placeholder="Ban / Tiểu ban (vd: Ban Truyền Thông · Tiểu ban Thiết kế)"
                  className={cmsInputClass}
                />
                <datalist id="org-department-suggestions">
                  {DEPARTMENT_NAME_SUGGESTIONS.map((label) => (
                    <option key={label} value={label} />
                  ))}
                </datalist>
              </div>
              <input
                type="number"
                min={0}
                value={orgForm.sortOrder}
                onChange={(e) =>
                  setOrgForm((p) => ({ ...p, sortOrder: Number(e.target.value) || 0 }))
                }
                placeholder="Thứ tự hiển thị"
                className={cmsInputClass}
              />
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-medium text-[#1E293B]">
                <input
                  type="checkbox"
                  checked={orgForm.isActive}
                  onChange={(e) => setOrgForm((p) => ({ ...p, isActive: e.target.checked }))}
                  className="h-4 w-4"
                />
                <span>Đang hiển thị công khai</span>
              </label>
            </div>
            <ImageUploader
              label="Ảnh đại diện"
              folder="org"
              visibility="public"
              value={orgForm.avatarUrl}
              onChange={(avatarUrl) => setOrgForm((p) => ({ ...p, avatarUrl }))}
            />
            <textarea
              rows={3}
              value={orgForm.bio ?? ''}
              onChange={(e) => setOrgForm((p) => ({ ...p, bio: e.target.value }))}
              placeholder="Giới thiệu ngắn"
              className={cmsTextareaClass}
            />
            <button
              type="submit"
              disabled={isBusy}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0284C7] px-5 text-sm font-semibold text-white hover:bg-[#0369A1]"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{orgForm.id ? 'Cập nhật nhân sự' : 'Thêm nhân sự'}</span>
            </button>
          </form>
        </div>
      ) : null}

      {/* Tab 3: FAQs */}
      {activeTab === 'faqs' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-2 rounded-2xl border border-[#E2E8F0] bg-white p-4 lg:col-span-5">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1E293B]">Danh sách FAQ</h3>
              <button
                type="button"
                onClick={() =>
                  setFaqForm({
                    question: '',
                    answerMd: '',
                    sortOrder: faqs.length,
                    isPublished: true,
                  })
                }
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#0284C7] px-3 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Thêm</span>
              </button>
            </div>
            {faqs.map((faq) => (
              <div
                key={faq.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3"
              >
                <button
                  type="button"
                  onClick={() => setFaqForm(faq)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="line-clamp-2 text-sm font-semibold text-[#1E293B]">{faq.question}</p>
                  <p className="text-xs text-[#475569]">
                    Thứ tự {faq.sortOrder} · {faq.isPublished ? 'Hiển thị' : 'Ẩn'}
                  </p>
                </button>
                <button
                  type="button"
                  aria-label={`Xóa câu hỏi ${faq.question}`}
                  onClick={() =>
                    deleteCollectionItem(
                      '/api/cms/faqs',
                      faq.id,
                      () => setFaqs((prev) => prev.filter((item) => item.id !== faq.id)),
                      'FAQ',
                    )
                  }
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitCollectionItem<ClubFaqRecord>(
                '/api/cms/faqs',
                'faq',
                {
                  question: faqForm.question.trim(),
                  answerMd: faqForm.answerMd.trim(),
                  sortOrder: Number(faqForm.sortOrder) || 0,
                  isPublished: faqForm.isPublished,
                },
                faqForm.id,
                (saved) => {
                  setFaqs((prev) =>
                    prev.some((f) => f.id === saved.id)
                      ? prev.map((f) => (f.id === saved.id ? saved : f))
                      : [...prev, saved],
                  );
                  setFaqForm(saved);
                },
                'Đã lưu FAQ thành công.',
              );
            }}
            className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 lg:col-span-7"
          >
            <h3 className="text-base font-bold text-[#1E293B]">
              {faqForm.id ? 'Chỉnh sửa FAQ' : 'Thêm FAQ mới'}
            </h3>
            <input
              type="text"
              required
              value={faqForm.question}
              onChange={(e) => setFaqForm((p) => ({ ...p, question: e.target.value }))}
              placeholder="Câu hỏi *"
              className={cmsInputClass}
            />
            <textarea
              rows={5}
              required
              value={faqForm.answerMd}
              onChange={(e) => setFaqForm((p) => ({ ...p, answerMd: e.target.value }))}
              placeholder="Câu trả lời (hỗ trợ Markdown) *"
              className={cmsTextareaClass}
            />
            <div className="flex flex-wrap items-center gap-4">
              <input
                type="number"
                min={0}
                value={faqForm.sortOrder}
                onChange={(e) =>
                  setFaqForm((p) => ({ ...p, sortOrder: Number(e.target.value) || 0 }))
                }
                className={`${cmsInputClass} max-w-[140px]`}
              />
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-medium text-[#1E293B]">
                <input
                  type="checkbox"
                  checked={faqForm.isPublished}
                  onChange={(e) => setFaqForm((p) => ({ ...p, isPublished: e.target.checked }))}
                  className="h-4 w-4"
                />
                <span>Xuất bản công khai</span>
              </label>
            </div>
            <button
              type="submit"
              disabled={isBusy}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0284C7] px-5 text-sm font-semibold text-white hover:bg-[#0369A1]"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{faqForm.id ? 'Cập nhật FAQ' : 'Thêm FAQ'}</span>
            </button>
          </form>
        </div>
      ) : null}

      {/* Tab 4: Partners */}
      {activeTab === 'partners' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-2 rounded-2xl border border-[#E2E8F0] bg-white p-4 lg:col-span-5">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1E293B]">Danh sách đối tác</h3>
              <button
                type="button"
                onClick={() =>
                  setPartnerForm({
                    name: '',
                    partnerType: 'enterprise',
                    logoUrl: null,
                    websiteUrl: '',
                    description: '',
                    sortOrder: partners.length,
                    isActive: true,
                  })
                }
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#0284C7] px-3 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Thêm</span>
              </button>
            </div>
            {partners.map((partner) => (
              <div
                key={partner.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3"
              >
                <button
                  type="button"
                  onClick={() => setPartnerForm(partner)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate text-sm font-semibold text-[#1E293B]">{partner.name}</p>
                  <p className="truncate text-xs text-[#475569]">
                    {partner.partnerType} · {partner.isActive ? 'Đang hợp tác' : 'Ẩn'}
                  </p>
                </button>
                <button
                  type="button"
                  aria-label={`Xóa đối tác ${partner.name}`}
                  onClick={() =>
                    deleteCollectionItem(
                      '/api/cms/partners',
                      partner.id,
                      () => setPartners((prev) => prev.filter((item) => item.id !== partner.id)),
                      partner.name,
                    )
                  }
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitCollectionItem<PartnerRecord>(
                '/api/cms/partners',
                'partner',
                {
                  name: partnerForm.name.trim(),
                  partnerType: partnerForm.partnerType.trim() || 'enterprise',
                  logoUrl: partnerForm.logoUrl,
                  websiteUrl: partnerForm.websiteUrl?.trim() || null,
                  description: partnerForm.description?.trim() || null,
                  sortOrder: Number(partnerForm.sortOrder) || 0,
                  isActive: partnerForm.isActive,
                },
                partnerForm.id,
                (saved) => {
                  setPartners((prev) =>
                    prev.some((pt) => pt.id === saved.id)
                      ? prev.map((pt) => (pt.id === saved.id ? saved : pt))
                      : [...prev, saved],
                  );
                  setPartnerForm(saved);
                },
                'Đã lưu thông tin đối tác.',
              );
            }}
            className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 lg:col-span-7"
          >
            <h3 className="text-base font-bold text-[#1E293B]">
              {partnerForm.id ? 'Chỉnh sửa đối tác' : 'Thêm đối tác mới'}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                value={partnerForm.name}
                onChange={(e) => setPartnerForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Tên đối tác *"
                className={cmsInputClass}
              />
              <input
                type="text"
                value={partnerForm.partnerType}
                onChange={(e) => setPartnerForm((p) => ({ ...p, partnerType: e.target.value }))}
                placeholder="Loại đối tác (enterprise / academic / community)"
                className={cmsInputClass}
              />
              <input
                type="url"
                value={partnerForm.websiteUrl ?? ''}
                onChange={(e) => setPartnerForm((p) => ({ ...p, websiteUrl: e.target.value }))}
                placeholder="Website (https://...)"
                className={cmsInputClass}
              />
              <input
                type="number"
                min={0}
                value={partnerForm.sortOrder}
                onChange={(e) =>
                  setPartnerForm((p) => ({ ...p, sortOrder: Number(e.target.value) || 0 }))
                }
                placeholder="Thứ tự"
                className={cmsInputClass}
              />
            </div>
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-medium text-[#1E293B]">
              <input
                type="checkbox"
                checked={partnerForm.isActive}
                onChange={(e) => setPartnerForm((p) => ({ ...p, isActive: e.target.checked }))}
                className="h-4 w-4"
              />
              <span>Hiển thị trên trang Đối tác</span>
            </label>
            <ImageUploader
              label="Logo đối tác"
              folder="partners"
              visibility="public"
              value={partnerForm.logoUrl}
              onChange={(logoUrl) => setPartnerForm((p) => ({ ...p, logoUrl }))}
            />
            <textarea
              rows={3}
              value={partnerForm.description ?? ''}
              onChange={(e) => setPartnerForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Mô tả hợp tác"
              className={cmsTextareaClass}
            />
            <button
              type="submit"
              disabled={isBusy}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0284C7] px-5 text-sm font-semibold text-white hover:bg-[#0369A1]"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{partnerForm.id ? 'Cập nhật đối tác' : 'Thêm đối tác'}</span>
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
