'use client';

import { useState, type Dispatch, type SetStateAction } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { ImageUploader } from '@/components/cms/ImageUploader';
import { cmsInputClass, cmsTextareaClass } from '@/components/cms/cms-utils';
import { DEPARTMENT_NAME_SUGGESTIONS } from '@/modules/club/org-structure';
import type { ClubOrgGroupType, ClubOrgMemberRecord } from '@/modules/club/schemas';
import type { ClubMemberPickOption } from '@/modules/pages/data';

const CUSTOM_ORG_DEPT_VALUE = '__custom__';

const ORG_GROUP_LABELS: Record<ClubOrgGroupType, string> = {
  bcn: 'Ban Chủ Nhiệm (BCN)',
  department: 'Ban Truyền Thông / Ban Thành Viên',
  advisor: 'Ban Cố vấn',
};

function inferOrgGroupType(departmentName: string | null | undefined, isBcn = false): ClubOrgGroupType {
  const normalized = (departmentName ?? '').trim().toLowerCase();
  if (normalized.includes('cố vấn') || normalized.includes('advisor')) {
    return 'advisor';
  }
  if (isBcn || normalized.includes('chủ nhiệm') || normalized === 'bcn') {
    return 'bcn';
  }
  return 'department';
}

type Props = {
  orgMembers: ClubOrgMemberRecord[];
  setOrgMembers: Dispatch<SetStateAction<ClubOrgMemberRecord[]>>;
  clubMembers: ClubMemberPickOption[];
  isBusy: boolean;
  setFeedback: Dispatch<SetStateAction<{ type: 'success' | 'error'; message: string } | null>>;
  submitCollectionItem: <T extends { id: string }>(
    baseEndpoint: string,
    itemKey: string,
    payload: Record<string, unknown>,
    id: string | undefined,
    onSaved: (saved: T) => void,
    successMsg: string,
  ) => Promise<void>;
  deleteCollectionItem: (
    baseEndpoint: string,
    id: string,
    onDeleted: () => void,
    label: string,
  ) => Promise<void>;
};

export function OrgMembersTab({
  orgMembers,
  setOrgMembers,
  clubMembers,
  isBusy,
  setFeedback,
  submitCollectionItem,
  deleteCollectionItem,
}: Props) {
  const [selectedSourceMemberId, setSelectedSourceMemberId] = useState('');
  const [orgCustomDepartment, setOrgCustomDepartment] = useState(false);
  const [orgForm, setOrgForm] = useState<Omit<ClubOrgMemberRecord, 'id'> & { id?: string }>({
    fullName: '',
    roleTitle: '',
    groupType: 'bcn',
    departmentName: 'Ban Chủ Nhiệm',
    avatarUrl: null,
    bio: '',
    sortOrder: 0,
    isActive: true,
  });

  const normalizeOrgName = (value: string) => value.normalize('NFC').trim().toLowerCase();

  function applyOrgDepartmentSelect(value: string) {
    if (value === CUSTOM_ORG_DEPT_VALUE) {
      setOrgCustomDepartment(true);
      setOrgForm((p) => ({
        ...p,
        departmentName: '',
        groupType: inferOrgGroupType(''),
      }));
      return;
    }
    setOrgCustomDepartment(false);
    setOrgForm((p) => ({
      ...p,
      departmentName: value,
      groupType: inferOrgGroupType(value),
    }));
  }

  function applySourceClubMember(memberId: string) {
    setSelectedSourceMemberId(memberId);
    const chosen = clubMembers.find((m) => m.id === memberId);
    if (!chosen) return;

    const existing = orgMembers.find(
      (item) => normalizeOrgName(item.fullName) === normalizeOrgName(chosen.fullName),
    );
    if (existing) {
      const existingDept = existing.departmentName?.trim() ?? '';
      setOrgCustomDepartment(
        Boolean(existingDept) && !DEPARTMENT_NAME_SUGGESTIONS.includes(existingDept),
      );
      setOrgForm(existing);
      setSelectedSourceMemberId('');
      setFeedback({
        type: 'success',
        message: `Đã mở hồ sơ giới thiệu có sẵn của ${existing.fullName} để chỉnh sửa (tránh tạo trùng).`,
      });
      return;
    }

    const dept = chosen.department?.trim() || (chosen.isBcn ? 'Ban Chủ Nhiệm' : 'Ban Thành Viên');
    const isSuggested = DEPARTMENT_NAME_SUGGESTIONS.includes(dept);
    setOrgCustomDepartment(!isSuggested);

    const combinedBio = [chosen.cohortClassMajor?.trim(), chosen.bio?.trim()]
      .filter(Boolean)
      .join(' · ');

    setOrgForm((p) => ({
      ...p,
      fullName: chosen.fullName,
      roleTitle: chosen.positionLabel?.trim() || '',
      departmentName: dept,
      groupType: inferOrgGroupType(dept, chosen.isBcn),
      bio: combinedBio || p.bio || '',
    }));
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 lg:col-span-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[var(--ink-primary)]">
              Danh sách nhân sự giới thiệu
            </h3>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              Thành viên CLB (active) luôn tự động hiển thị trên danh bạ /gioi-thieu (
              {clubMembers.length}). Xóa ở đây chỉ gỡ ảnh/ghi đè CMS, không xóa tài khoản gốc
              và không làm mất tên trên danh bạ.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedSourceMemberId('');
              setOrgCustomDepartment(false);
              setOrgForm({
                fullName: '',
                roleTitle: '',
                groupType: 'bcn',
                departmentName: 'Ban Chủ Nhiệm',
                avatarUrl: null,
                bio: '',
                sortOrder: 0,
                isActive: true,
              });
            }}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl bg-[var(--brand-primary)] px-3 text-xs font-semibold text-[var(--brand-on-primary)]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Thêm</span>
          </button>
        </div>
        {orgMembers.map((member) => (
          <div
            key={member.id}
            className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3"
          >
            <button
              type="button"
              onClick={() => {
                setSelectedSourceMemberId('');
                const dept = member.departmentName?.trim() ?? '';
                setOrgCustomDepartment(
                  Boolean(dept) && !DEPARTMENT_NAME_SUGGESTIONS.includes(dept),
                );
                setOrgForm(member);
              }}
              className="min-w-0 flex-1 text-left"
            >
              <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                {member.fullName}
              </p>
              <p className="truncate text-xs text-[var(--ink-secondary)]">
                {member.roleTitle || 'Thành viên'} ·{' '}
                {member.departmentName || ORG_GROUP_LABELS[member.groupType]}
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
                      setSelectedSourceMemberId('');
                      setOrgCustomDepartment(false);
                      setOrgForm({
                        fullName: '',
                        roleTitle: '',
                        groupType: 'bcn',
                        departmentName: 'Ban Chủ Nhiệm',
                        avatarUrl: null,
                        bio: '',
                        sortOrder: 0,
                        isActive: true,
                      });
                    }
                  },
                  member.fullName,
                )
              }
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[var(--status-danger)] hover:bg-[var(--status-danger-soft)]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const cleanDept = orgForm.departmentName?.trim() || null;
          void submitCollectionItem<ClubOrgMemberRecord>(
            '/api/cms/org-members',
            'orgMember',
            {
              fullName: orgForm.fullName.trim(),
              roleTitle: orgForm.roleTitle.trim() || 'Thành viên',
              groupType: inferOrgGroupType(cleanDept, orgForm.groupType === 'bcn'),
              departmentName: cleanDept,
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
        className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 lg:col-span-7"
      >
        <h3 className="text-base font-bold text-[var(--ink-primary)]">
          {orgForm.id ? 'Chỉnh sửa nhân sự' : 'Thêm nhân sự mới'}
        </h3>

        {clubMembers.length > 0 && !orgForm.id ? (
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3">
            <label
              htmlFor="org-source-member-pick"
              className="mb-1.5 block text-xs font-semibold text-[var(--ink-primary)]"
            >
              Chọn sẵn từ danh sách thành viên CLB (tránh lệch tên)
            </label>
            <select
              id="org-source-member-pick"
              value={selectedSourceMemberId}
              onChange={(e) => applySourceClubMember(e.target.value)}
              className={cmsInputClass}
            >
              <option value="">-- Nhập mới (VD: Ban Cố vấn) hoặc chọn thành viên --</option>
              {clubMembers.map((member) => {
                const hasCmsProfile = orgMembers.some(
                  (item) => normalizeOrgName(item.fullName) === normalizeOrgName(member.fullName),
                );
                return (
                  <option key={member.id} value={member.id}>
                    {member.fullName}
                    {member.department ? ` · ${member.department}` : ''}
                    {hasCmsProfile ? ' · (đã có hồ sơ CMS)' : ''}
                  </option>
                );
              })}
            </select>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            type="text"
            required
            value={orgForm.fullName}
            onChange={(e) => setOrgForm((p) => ({ ...p, fullName: e.target.value }))}
            placeholder="Họ và tên *"
            aria-label="Họ và tên nhân sự"
            className={cmsInputClass}
          />
          <input
            type="text"
            value={orgForm.roleTitle}
            onChange={(e) => setOrgForm((p) => ({ ...p, roleTitle: e.target.value }))}
            placeholder="Chức danh (không bắt buộc, mặc định: Thành viên)"
            aria-label="Chức danh nhân sự"
            className={cmsInputClass}
          />
          <div className="sm:col-span-2">
            <select
              aria-label="Chọn Ban hoặc Tiểu ban"
              value={
                orgCustomDepartment
                  ? CUSTOM_ORG_DEPT_VALUE
                  : orgForm.departmentName || DEPARTMENT_NAME_SUGGESTIONS[0]
              }
              onChange={(e) => applyOrgDepartmentSelect(e.target.value)}
              className={cmsInputClass}
            >
              {DEPARTMENT_NAME_SUGGESTIONS.map((label) => (
                <option key={label} value={label}>
                  {label}
                </option>
              ))}
              <option value={CUSTOM_ORG_DEPT_VALUE}>Khác (nhập tên ban cụ thể)...</option>
            </select>
            {orgCustomDepartment ? (
              <input
                type="text"
                required
                value={orgForm.departmentName ?? ''}
                onChange={(e) =>
                  setOrgForm((p) => ({
                    ...p,
                    departmentName: e.target.value,
                    groupType: inferOrgGroupType(e.target.value),
                  }))
                }
                placeholder="Nhập tên ban / tiểu ban cụ thể"
                aria-label="Tên ban hoặc tiểu ban tùy chỉnh"
                className={`${cmsInputClass} mt-2`}
              />
            ) : null}
          </div>
          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-medium text-[var(--ink-primary)] sm:col-span-2">
            <input
              type="checkbox"
              checked={orgForm.isActive}
              onChange={(e) => setOrgForm((p) => ({ ...p, isActive: e.target.checked }))}
              className="h-4 w-4"
            />
            <span>
              Áp dụng hồ sơ giới thiệu tùy chỉnh này (tắt hoặc xóa sẽ dùng thông tin từ bảng thành viên)
            </span>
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
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          <span>{orgForm.id ? 'Cập nhật nhân sự' : 'Thêm nhân sự'}</span>
        </button>
      </form>
    </div>
  );
}
