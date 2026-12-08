'use client';

import { useState } from 'react';
import { Building2, HelpCircle, Settings, Users } from 'lucide-react';
import type {
  ClubFaqRecord,
  ClubOrgMemberRecord,
  ClubSettingsRecord,
  PartnerRecord,
} from '@/modules/club/schemas';
import type { ClubMemberPickOption } from '@/modules/pages/data';
import { GeneralClubSettingsTab } from './GeneralClubSettingsTab';
import { OrgMembersTab } from './OrgMembersTab';
import { FaqsManagementTab, PartnersManagementTab } from './PartnersFaqsTab';

type ClubConfigManagerProps = {
  initialSettings: ClubSettingsRecord;
  initialOrgMembers: ClubOrgMemberRecord[];
  clubMembers: ClubMemberPickOption[];
  initialFaqs: ClubFaqRecord[];
  initialPartners: PartnerRecord[];
};

type ConfigTab = 'settings' | 'org' | 'faqs' | 'partners';

/**
 * Tabbed CMS manager for Club Settings, Org Chart Members, FAQs, and Partners.
 */
export function ClubConfigManager({
  initialSettings,
  initialOrgMembers,
  clubMembers,
  initialFaqs,
  initialPartners,
}: ClubConfigManagerProps) {
  const [activeTab, setActiveTab] = useState<ConfigTab>('settings');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [isBusy, setIsBusy] = useState(false);

  const [settings, setSettings] = useState<ClubSettingsRecord>(initialSettings);
  const [orgMembers, setOrgMembers] = useState<ClubOrgMemberRecord[]>(initialOrgMembers);
  const [faqs, setFaqs] = useState<ClubFaqRecord[]>(initialFaqs);
  const [partners, setPartners] = useState<PartnerRecord[]>(initialPartners);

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
      <div className="flex flex-wrap gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2">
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
                  ? 'bg-[var(--brand-primary)] text-white'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]'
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
              ? 'border-[var(--status-success)]/30 bg-[var(--status-success-soft)] text-[var(--status-success)]'
              : 'border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] text-[var(--status-danger)]'
          }`}
        >
          {feedback.message}
        </div>
      ) : null}

      {activeTab === 'settings' ? (
        <GeneralClubSettingsTab
          settings={settings}
          setSettings={setSettings}
          isBusy={isBusy}
          onSubmit={saveSettings}
        />
      ) : null}

      {activeTab === 'org' ? (
        <OrgMembersTab
          orgMembers={orgMembers}
          setOrgMembers={setOrgMembers}
          clubMembers={clubMembers}
          isBusy={isBusy}
          setFeedback={setFeedback}
          submitCollectionItem={submitCollectionItem}
          deleteCollectionItem={deleteCollectionItem}
        />
      ) : null}

      {activeTab === 'faqs' ? (
        <FaqsManagementTab
          faqs={faqs}
          setFaqs={setFaqs}
          isBusy={isBusy}
          submitCollectionItem={submitCollectionItem}
          deleteCollectionItem={deleteCollectionItem}
        />
      ) : null}

      {activeTab === 'partners' ? (
        <PartnersManagementTab
          partners={partners}
          setPartners={setPartners}
          isBusy={isBusy}
          submitCollectionItem={submitCollectionItem}
          deleteCollectionItem={deleteCollectionItem}
        />
      ) : null}
    </div>
  );
}
