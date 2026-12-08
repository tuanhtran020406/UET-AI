'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Clock, LogOut, UserCheck, X } from 'lucide-react';
import type { CoreMemberSession } from '@/modules/auth/types';
import {
  MEMBER_DEPARTMENT_SUGGESTIONS,
  normalizeMemberDepartment,
} from '@/modules/club/org-structure';

type MemberOnboardingModalProps = {
  member: CoreMemberSession;
  mode?: 'onboarding' | 'edit';
  onClose?: () => void;
};

const CUSTOM_DEPARTMENT_VALUE = '__custom__';

function resolveInitialDepartmentState(initialDepartment: string | null | undefined): {
  selected: string;
  custom: string;
} {
  const normalized = normalizeMemberDepartment(initialDepartment) ?? initialDepartment?.trim() ?? '';
  if (!normalized) {
    return { selected: '', custom: '' };
  }
  if (MEMBER_DEPARTMENT_SUGGESTIONS.includes(normalized)) {
    return { selected: normalized, custom: '' };
  }
  return { selected: CUSTOM_DEPARTMENT_VALUE, custom: normalized };
}

/**
 * Member profile modal supporting both:
 * 1) `onboarding` mode: blocking first-login confirmation modal pre-filled from Google Sheets.
 * 2) `edit` mode: self-service profile editor accessible from header; any edits/additions
 *    are staged for Admin review while the member continues using the portal with base Sheet info.
 */
export function MemberOnboardingModal({
  member,
  mode = 'onboarding',
  onClose,
}: MemberOnboardingModalProps) {
  const router = useRouter();
  const isEditMode = mode === 'edit';
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const fullNameInputRef = useRef<HTMLInputElement | null>(null);

  const hasPendingEdit = isEditMode && member.profileReviewStatus === 'pending' && Boolean(member.pendingProfile);
  const sourceProfile = hasPendingEdit && member.pendingProfile ? member.pendingProfile : null;

  const initialDept = resolveInitialDepartmentState(
    sourceProfile ? sourceProfile.department : member.department,
  );

  const [fullName, setFullName] = useState(
    (sourceProfile ? sourceProfile.fullName : member.fullName)?.trim() ?? '',
  );
  const [cohortClassMajor, setCohortClassMajor] = useState(
    (sourceProfile ? sourceProfile.cohortClassMajor : member.cohortClassMajor)?.trim() ?? '',
  );
  const [school, setSchool] = useState(
    (sourceProfile ? sourceProfile.school : member.school)?.trim() ?? '',
  );
  const [departmentChoice, setDepartmentChoice] = useState(initialDept.selected);
  const [customDepartment, setCustomDepartment] = useState(initialDept.custom);
  const [bio, setBio] = useState(
    (sourceProfile ? sourceProfile.bio : member.bio)?.trim() ?? '',
  );

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const resolvedDepartment =
    departmentChoice === CUSTOM_DEPARTMENT_VALUE ? customDepartment.trim() : departmentChoice;
  const trimmedBioLength = bio.trim().length;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    fullNameInputRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (isEditMode && event.key === 'Escape') {
        onClose?.();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;

      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      } else if (!dialogRef.current.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isEditMode, onClose]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting || isLoggingOut) return;

    const trimmedName = fullName.trim();
    const trimmedCohort = cohortClassMajor.trim();
    const trimmedSchool = school.trim();
    const trimmedDept = resolvedDepartment.trim();
    const trimmedBio = bio.trim();

    if (trimmedName.length < 2) {
      setErrorMessage('Họ và tên phải có ít nhất 2 ký tự.');
      return;
    }
    if (trimmedCohort.length < 2) {
      setErrorMessage('Vui lòng nhập lớp / khóa / ngành học.');
      return;
    }
    if (trimmedDept.length < 2) {
      setErrorMessage('Vui lòng chọn hoặc nhập ban bạn đang tham gia.');
      return;
    }
    if (trimmedBio.length > 0 && trimmedBio.length < 10) {
      setErrorMessage('Nếu nhập mô tả bản thân, vui lòng viết tối thiểu 10 ký tự hợp lệ.');
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/member/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: trimmedName,
          cohortClassMajor: trimmedCohort,
          school: trimmedSchool || null,
          department: trimmedDept,
          bio: trimmedBio || null,
        }),
      });

      const result = (await response.json()) as {
        ok?: boolean;
        error?: string;
      };

      if (!response.ok || !result.ok) {
        setErrorMessage(result.error ?? 'Không thể lưu thông tin. Vui lòng kiểm tra lại.');
        return;
      }

      if (isEditMode) {
        onClose?.();
      }
      router.refresh();
    } catch {
      setErrorMessage('Lỗi kết nối tới máy chủ. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleLogout() {
    if (isLoggingOut || isSubmitting) return;
    setIsLoggingOut(true);
    setErrorMessage(null);
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) {
        throw new Error('Logout failed');
      }
      router.refresh();
    } catch {
      setErrorMessage('Không thể đăng xuất lúc này. Vui lòng thử lại.');
      setIsLoggingOut(false);
    }
  }

  const inputClasses =
    'min-h-[44px] w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-tertiary)] focus:border-[var(--brand-teal)]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      role="presentation"
      onClick={
        isEditMode
          ? (event) => {
              if (event.target === event.currentTarget) {
                onClose?.();
              }
            }
          : undefined
      }
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="member-onboarding-title"
        aria-describedby="member-onboarding-desc"
        className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-[12px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-popover)] sm:p-7"
      >
        <div className="flex items-start gap-3.5 border-b border-[var(--border-hairline)] pb-4">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-primary-soft)] text-[var(--brand-primary-ink)]">
            <UserCheck className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2
              id="member-onboarding-title"
              className="text-xl font-bold tracking-tight text-[var(--ink-primary)]"
            >
              {isEditMode ? 'Cập nhật hồ sơ thành viên' : 'Xác nhận thông tin thành viên lần đầu'}
            </h2>
            <p id="member-onboarding-desc" className="mt-1 text-sm text-[var(--ink-secondary)]">
              {isEditMode
                ? 'Bạn có thể gửi đề xuất chỉnh sửa hoặc bổ sung hồ sơ. Thay đổi sẽ cần Admin duyệt trước khi cập nhật chính thức.'
                : 'Thông tin bên dưới được đồng bộ sẵn từ danh sách CLB. Vui lòng kiểm tra, bổ sung nếu thiếu trước khi tiếp tục.'}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className="inline-block rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 font-mono text-xs text-[var(--ink-secondary)]">
                {member.email}
              </span>
              <span className="inline-block rounded-[6px] border border-[var(--brand-primary)]/30 bg-[var(--brand-primary-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--brand-primary-ink)]">
                Chức vụ: {member.positionLabel?.trim() || 'Thành viên'}
              </span>
            </div>
          </div>
          {isEditMode ? (
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng hộp thoại cập nhật hồ sơ"
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {member.profileReviewStatus === 'pending' ? (
            <div className="flex items-start gap-2 rounded-[8px] border border-[var(--status-warning)]/35 bg-[var(--status-warning-soft)] px-3.5 py-2.5 text-xs leading-relaxed font-medium text-[var(--status-warning)]">
              <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Bản bổ sung trước đó của bạn đang <strong>chờ Admin duyệt</strong>. Trong lúc chờ,
                bạn vẫn dùng web bình thường với thông tin gốc từ danh sách CLB.
              </span>
            </div>
          ) : null}

          {member.profileReviewStatus === 'rejected' ? (
            <div className="flex items-start gap-2 rounded-[8px] border border-[var(--status-danger)]/35 bg-[var(--status-danger-soft)] px-3.5 py-2.5 text-xs leading-relaxed font-medium text-[var(--status-danger)]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Đề xuất bổ sung trước đó chưa được duyệt
                {member.profileReviewNote ? `: ${member.profileReviewNote}` : '.'}
              </span>
            </div>
          ) : null}

          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[8px] border border-[var(--status-danger)]/35 bg-[var(--status-danger-soft)] px-3.5 py-2.5 text-sm font-medium text-[var(--status-danger)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          <div>
            <label
              htmlFor="onboarding-full-name"
              className="mb-1.5 block text-sm font-semibold text-[var(--ink-primary)]"
            >
              Họ và tên <span className="text-[var(--status-danger)]">*</span>
            </label>
            <input
              ref={fullNameInputRef}
              id="onboarding-full-name"
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ví dụ: Nguyễn Văn An"
              className={inputClasses}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="onboarding-cohort-class-major"
                className="mb-1.5 block text-sm font-semibold text-[var(--ink-primary)]"
              >
                Lớp / Khóa / Ngành học <span className="text-[var(--status-danger)]">*</span>
              </label>
              <input
                id="onboarding-cohort-class-major"
                type="text"
                required
                minLength={2}
                maxLength={160}
                value={cohortClassMajor}
                onChange={(e) => setCohortClassMajor(e.target.value)}
                placeholder="Ví dụ: K68-CS1 hoặc QH-2024-I/CQ-AI"
                className={inputClasses}
              />
            </div>

            <div>
              <label
                htmlFor="onboarding-school"
                className="mb-1.5 block text-sm font-semibold text-[var(--ink-primary)]"
              >
                Trường
              </label>
              <input
                id="onboarding-school"
                type="text"
                maxLength={160}
                value={school}
                onChange={(e) => setSchool(e.target.value)}
                placeholder="Ví dụ: ĐH Công nghệ - ĐHQGHN"
                className={inputClasses}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="onboarding-department"
              className="mb-1.5 block text-sm font-semibold text-[var(--ink-primary)]"
            >
              Ban / Tiểu ban <span className="text-[var(--status-danger)]">*</span>
            </label>
            <select
              id="onboarding-department"
              required
              value={departmentChoice}
              onChange={(e) => setDepartmentChoice(e.target.value)}
              className={inputClasses}
            >
              <option value="" disabled>
                -- Chọn ban / tiểu ban --
              </option>
              {MEMBER_DEPARTMENT_SUGGESTIONS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
              <option value={CUSTOM_DEPARTMENT_VALUE}>Khác (nhập tên ban cụ thể)...</option>
            </select>

            {departmentChoice === CUSTOM_DEPARTMENT_VALUE ? (
              <div className="mt-2">
                <label
                  htmlFor="onboarding-custom-department"
                  className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]"
                >
                  Tên ban hoặc tiểu ban cụ thể{' '}
                  <span className="text-[var(--status-danger)]">*</span>
                </label>
                <input
                  id="onboarding-custom-department"
                  type="text"
                  required
                  minLength={2}
                  maxLength={150}
                  value={customDepartment}
                  onChange={(e) => setCustomDepartment(e.target.value)}
                  placeholder="Nhập tên ban / tiểu ban bạn đang tham gia"
                  className={inputClasses}
                />
              </div>
            ) : null}
          </div>

          <div>
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <label
                htmlFor="onboarding-bio"
                className="block text-sm font-semibold text-[var(--ink-primary)]"
              >
                Mô tả ngắn về bản thân{' '}
                <span className="text-xs font-normal text-[var(--ink-tertiary)]">(tùy chọn)</span>
              </label>
              {trimmedBioLength > 0 ? (
                <span
                  className={`font-mono text-xs tabular-nums ${
                    trimmedBioLength >= 10
                      ? 'text-[var(--status-success)]'
                      : 'text-[var(--status-warning)]'
                  }`}
                >
                  {trimmedBioLength}/10+ ký tự
                </span>
              ) : null}
            </div>
            <textarea
              id="onboarding-bio"
              maxLength={1000}
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Giới thiệu ngắn về hướng quan tâm (AI/ML, NLP, CV, Thiết kế...), kỹ năng hoặc mục tiêu khi tham gia UET AI."
              className="w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--ink-primary)] placeholder:text-[var(--ink-tertiary)] focus:border-[var(--brand-teal)]"
            />
            <p className="mt-1 text-xs text-[var(--ink-tertiary)]">
              Nếu sửa hoặc bổ sung khác với danh sách Google Sheet, Admin sẽ duyệt trước khi cập
              nhật lên hệ thống; trong lúc chờ bạn vẫn xem web bình thường.
            </p>
          </div>

          <div className="flex flex-col-reverse gap-2.5 border-t border-[var(--border-hairline)] pt-4 sm:flex-row sm:items-center sm:justify-between">
            {isEditMode ? (
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                Hủy
              </button>
            ) : (
              <button
                type="button"
                onClick={handleLogout}
                disabled={isSubmitting || isLoggingOut}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>{isLoggingOut ? 'Đang thoát...' : 'Đăng xuất tài khoản khác'}</span>
              </button>
            )}

            <button
              type="submit"
              disabled={isSubmitting || isLoggingOut}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[var(--brand-primary)] px-5 text-sm font-semibold text-[var(--brand-on-primary)] transition-colors hover:bg-[var(--brand-primary-hover)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>
                {isSubmitting
                  ? 'Đang gửi thông tin...'
                  : isEditMode
                    ? 'Gửi cập nhật chờ duyệt'
                    : 'Xác nhận & Tiếp tục'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
