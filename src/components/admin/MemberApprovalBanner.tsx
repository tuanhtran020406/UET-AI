'use client';

import type { Dispatch, SetStateAction } from 'react';
import { Check, X } from 'lucide-react';
import { cmsInputClass } from '@/components/cms/cms-utils';
import type { AdminMemberRecord } from '@/modules/admin-portal/gate';
import { MEMBER_DEPARTMENT_SUGGESTIONS } from '@/modules/club/org-structure';
import type { MemberProfileDraft } from './admin-types';

type PendingReviewCardProps = {
  member: AdminMemberRecord;
  isRowSaving: boolean;
  reviewNote: string;
  onChangeReviewNote: (note: string) => void;
  onReview: (memberId: string, decision: 'approve' | 'reject') => Promise<void>;
};

export function MemberPendingReviewCard({
  member,
  isRowSaving,
  reviewNote,
  onChangeReviewNote,
  onReview,
}: PendingReviewCardProps) {
  if (member.profileReviewStatus !== 'pending' || !member.pendingProfile) {
    return null;
  }

  return (
    <div className="mt-3 max-w-md space-y-2 rounded-xl border border-[var(--status-warning)]/40 bg-[var(--status-warning-soft)]/50 p-3 text-xs">
      <p className="font-bold text-[var(--ink-primary)]">
        Đề xuất cập nhật / bổ sung từ thành viên (chờ duyệt)
      </p>
      <div className="space-y-1 text-[var(--ink-secondary)]">
        <p>
          <span className="font-semibold text-[var(--ink-primary)]">Họ tên:</span>{' '}
          {member.fullName || '—'} →{' '}
          <strong className="text-[var(--ink-primary)]">{member.pendingProfile.fullName}</strong>
        </p>
        <p>
          <span className="font-semibold text-[var(--ink-primary)]">Lớp / Ngành:</span>{' '}
          {member.cohortClassMajor || '—'} →{' '}
          <strong className="text-[var(--ink-primary)]">
            {member.pendingProfile.cohortClassMajor || '—'}
          </strong>
        </p>
        <p>
          <span className="font-semibold text-[var(--ink-primary)]">Trường:</span>{' '}
          {member.school || '—'} →{' '}
          <strong className="text-[var(--ink-primary)]">
            {member.pendingProfile.school || '—'}
          </strong>
        </p>
        <p>
          <span className="font-semibold text-[var(--ink-primary)]">Ban:</span>{' '}
          {member.department || '—'} →{' '}
          <strong className="text-[var(--ink-primary)]">
            {member.pendingProfile.department || '—'}
          </strong>
        </p>
        <p>
          <span className="font-semibold text-[var(--ink-primary)]">Mô tả:</span>{' '}
          {member.pendingProfile.bio || '—'}
        </p>
      </div>
      <input
        type="text"
        value={reviewNote}
        onChange={(e) => onChangeReviewNote(e.target.value)}
        placeholder="Ghi chú / lý do (nếu từ chối)..."
        aria-label={`Ghi chú duyệt hồ sơ cho ${member.email}`}
        className={cmsInputClass}
      />
      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          disabled={isRowSaving}
          onClick={() => onReview(member.id, 'approve')}
          className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-lg bg-[var(--status-success)] px-3 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Duyệt cập nhật</span>
        </button>
        <button
          type="button"
          disabled={isRowSaving}
          onClick={() => onReview(member.id, 'reject')}
          className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-lg border border-[var(--status-danger)]/40 bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--status-danger)] hover:bg-[var(--status-danger-soft)] disabled:opacity-60"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Từ chối</span>
        </button>
      </div>
    </div>
  );
}

type InlineProfileEditorProps = {
  member: AdminMemberRecord;
  profileDraft: MemberProfileDraft;
  setProfileDraft: Dispatch<SetStateAction<MemberProfileDraft>>;
  isRowSaving: boolean;
  onSave: (memberId: string) => Promise<void>;
  onCancel: () => void;
};

export function MemberInlineProfileEditor({
  member,
  profileDraft,
  setProfileDraft,
  isRowSaving,
  onSave,
  onCancel,
}: InlineProfileEditorProps) {
  return (
    <div className="mt-3 max-w-sm space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3">
      <p className="text-xs font-semibold text-[var(--ink-primary)]">Chỉnh sửa hồ sơ thành viên</p>
      <div>
        <label className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">
          Họ và tên
        </label>
        <input
          type="text"
          value={profileDraft.fullName}
          onChange={(e) =>
            setProfileDraft((prev) => ({
              ...prev,
              fullName: e.target.value,
            }))
          }
          maxLength={120}
          aria-label={`Họ và tên của ${member.email}`}
          className={cmsInputClass}
        />
      </div>
      <div>
        <label className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">
          Lớp / Khóa / Ngành
        </label>
        <input
          type="text"
          value={profileDraft.cohortClassMajor}
          onChange={(e) =>
            setProfileDraft((prev) => ({
              ...prev,
              cohortClassMajor: e.target.value,
            }))
          }
          maxLength={120}
          placeholder="VD: K68 · CNTT · AI"
          aria-label={`Khóa lớp ngành của ${member.email}`}
          className={cmsInputClass}
        />
      </div>
      <div>
        <label className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">
          Trường
        </label>
        <input
          type="text"
          value={profileDraft.school}
          onChange={(e) =>
            setProfileDraft((prev) => ({
              ...prev,
              school: e.target.value,
            }))
          }
          maxLength={160}
          placeholder="VD: ĐH Công nghệ - ĐHQGHN"
          aria-label={`Trường của ${member.email}`}
          className={cmsInputClass}
        />
      </div>
      <div>
        <label className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">
          Ban / Tiểu ban
        </label>
        <select
          value={profileDraft.department}
          onChange={(e) =>
            setProfileDraft((prev) => ({
              ...prev,
              department: e.target.value,
            }))
          }
          aria-label={`Ban của ${member.email}`}
          className={cmsInputClass}
        >
          <option value="">-- Chưa chọn ban --</option>
          {profileDraft.department &&
          !MEMBER_DEPARTMENT_SUGGESTIONS.includes(profileDraft.department) ? (
            <option value={profileDraft.department}>{profileDraft.department}</option>
          ) : null}
          {MEMBER_DEPARTMENT_SUGGESTIONS.map((dept) => (
            <option key={dept} value={dept}>
              {dept}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="mb-1 block text-[11px] font-medium text-[var(--ink-secondary)]">
          Mô tả bản thân
        </label>
        <textarea
          rows={2}
          maxLength={500}
          value={profileDraft.bio}
          onChange={(e) =>
            setProfileDraft((prev) => ({
              ...prev,
              bio: e.target.value,
            }))
          }
          aria-label={`Mô tả bản thân của ${member.email}`}
          className={cmsInputClass}
        />
      </div>
      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          disabled={isRowSaving}
          onClick={() => onSave(member.id)}
          className="min-h-[38px] rounded-lg bg-[var(--brand-primary)] px-3 text-xs font-semibold text-[var(--brand-on-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
        >
          Lưu hồ sơ
        </button>
        <button
          type="button"
          disabled={isRowSaving}
          onClick={onCancel}
          className="min-h-[38px] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
        >
          Hủy
        </button>
      </div>
    </div>
  );
}
