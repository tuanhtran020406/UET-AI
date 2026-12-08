'use client';

import { useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { Pencil, RefreshCw, RotateCcw, UserPlus } from 'lucide-react';
import { cmsInputClass } from '@/components/cms/cms-utils';
import type {
  AdminMemberRecord,
  WhitelistSyncLogRecord,
} from '@/modules/admin-portal/gate';
import type { CoreAdminSession, MemberRole, MemberStatus } from '@/modules/auth/types';
import { MEMBER_DEPARTMENT_SUGGESTIONS } from '@/modules/club/org-structure';
import {
  MemberInlineProfileEditor,
  MemberPendingReviewCard,
} from './MemberApprovalBanner';
import {
  buildMemberDraftsMap,
  type AdminFeedbackState,
  type MemberProfileDraft,
  type MemberRowDraft,
  type ProfileFilterKey,
} from './admin-types';

type Props = {
  admin: CoreAdminSession;
  members: AdminMemberRecord[];
  setMembers: Dispatch<SetStateAction<AdminMemberRecord[]>>;
  syncLogs: WhitelistSyncLogRecord[];
  setSyncLogs: Dispatch<SetStateAction<WhitelistSyncLogRecord[]>>;
  setFeedback: Dispatch<SetStateAction<AdminFeedbackState | null>>;
};

export function MembersManagementTab({
  admin,
  members,
  setMembers,
  syncLogs,
  setSyncLogs,
  setFeedback,
}: Props) {
  const [searchQuery, setSearchQuery] = useState('');
  const [profileFilter, setProfileFilter] = useState<ProfileFilterKey>('all');
  const [showAddMember, setShowAddMember] = useState(false);
  const [addEmail, setAddEmail] = useState('');
  const [addFullName, setAddFullName] = useState('');
  const [addCohortClassMajor, setAddCohortClassMajor] = useState('');
  const [addSchool, setAddSchool] = useState('');
  const [addDepartment, setAddDepartment] = useState('');
  const [addPositionLabel, setAddPositionLabel] = useState('');
  const [addRole, setAddRole] = useState<MemberRole>('member');
  const [addStatus, setAddStatus] = useState<'active' | 'alumni'>('active');
  const [addIsBcn, setAddIsBcn] = useState(false);
  const [isAddingMember, setIsAddingMember] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [savingMemberId, setSavingMemberId] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [editingProfileMemberId, setEditingProfileMemberId] = useState<string | null>(null);
  const [profileDraft, setProfileDraft] = useState<MemberProfileDraft>({
    fullName: '',
    cohortClassMajor: '',
    school: '',
    department: '',
    bio: '',
  });
  const [memberDrafts, setMemberDrafts] = useState<Record<string, MemberRowDraft>>(() =>
    buildMemberDraftsMap(members),
  );

  async function refreshMembersAndLogs() {
    const response = await fetch('/api/admin/members', { cache: 'no-store' });
    const result = (await response.json()) as {
      ok?: boolean;
      members?: AdminMemberRecord[];
      syncLogs?: WhitelistSyncLogRecord[];
    };
    if (response.ok && result.ok && result.members) {
      setMembers(result.members);
      setMemberDrafts(buildMemberDraftsMap(result.members));
      if (result.syncLogs) {
        setSyncLogs(result.syncLogs);
      }
    }
  }

  async function handleSyncWhitelist() {
    setIsSyncing(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/admin/whitelist/sync', { method: 'POST' });
      const result = (await response.json()) as {
        ok?: boolean;
        error?: string;
        result?: {
          addedCount: number;
          updatedCount: number;
          movedToAlumniCount: number;
        };
      };

      await refreshMembersAndLogs();

      if (!response.ok || !result.ok) {
        setFeedback({
          type: 'error',
          message: result.error ?? 'Đồng bộ danh sách từ Google Sheets thất bại.',
        });
        return;
      }

      const counts = result.result;
      setFeedback({
        type: 'success',
        message: counts
          ? `Đồng bộ thành công: +${counts.addedCount} mới, ${counts.updatedCount} cập nhật, ${counts.movedToAlumniCount} chuyển Cựu thành viên.`
          : 'Đồng bộ danh sách thành công.',
      });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi đồng bộ whitelist.' });
    } finally {
      setIsSyncing(false);
    }
  }

  async function handleCreateMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isAddingMember) return;
    setIsAddingMember(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/admin/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: addEmail.trim(),
          fullName: addFullName.trim(),
          cohortClassMajor: addCohortClassMajor.trim() || null,
          school: addSchool.trim() || null,
          department: addDepartment.trim() || null,
          positionLabel: addPositionLabel.trim() || null,
          role: addRole,
          status: addStatus,
          isBcn: addIsBcn,
        }),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        member?: AdminMemberRecord;
        error?: string;
      };
      if (!response.ok || !result.ok || !result.member) {
        setFeedback({ type: 'error', message: result.error ?? 'Không thể thêm thành viên mới.' });
        return;
      }

      const created = result.member;
      setMembers((prev) => [created, ...prev]);
      setMemberDrafts((prev) => ({
        ...prev,
        [created.id]: {
          role: created.role,
          positionLabel: created.positionLabel ?? '',
          isBcn: created.isBcn,
          status: created.status,
        },
      }));
      setAddEmail('');
      setAddFullName('');
      setAddCohortClassMajor('');
      setAddSchool('');
      setAddDepartment('');
      setAddPositionLabel('');
      setAddRole('member');
      setAddStatus('active');
      setAddIsBcn(false);
      setShowAddMember(false);
      setFeedback({
        type: 'success',
        message: `Đã thêm thành viên ${created.email}. Bạn này có thể đăng nhập để xác nhận bổ sung hồ sơ.`,
      });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi thêm thành viên mới.' });
    } finally {
      setIsAddingMember(false);
    }
  }

  async function handleSaveMember(memberId: string) {
    const draft = memberDrafts[memberId];
    const currentMember = members.find((m) => m.id === memberId);
    if (!draft || !currentMember) return;

    const patchPayload: Record<string, unknown> = {};
    if (draft.role !== currentMember.role) {
      patchPayload.role = draft.role;
    }
    if (draft.status !== currentMember.status) {
      patchPayload.status = draft.status;
    }
    const normalizedPosition = draft.positionLabel.trim() || null;
    if (normalizedPosition !== (currentMember.positionLabel ?? null)) {
      patchPayload.positionLabel = normalizedPosition;
    }
    if (draft.isBcn !== currentMember.isBcn) {
      patchPayload.isBcn = draft.isBcn;
    }

    if (Object.keys(patchPayload).length === 0) {
      setFeedback({ type: 'success', message: 'Không có thay đổi nào cần lưu.' });
      return;
    }

    setSavingMemberId(memberId);
    setFeedback(null);
    try {
      const response = await fetch(`/api/admin/members/${memberId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patchPayload),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        member?: AdminMemberRecord;
        error?: string;
      };
      if (!response.ok || !result.ok || !result.member) {
        setFeedback({ type: 'error', message: result.error ?? 'Không thể cập nhật thành viên.' });
        return;
      }

      const updated = result.member;
      setMembers((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      setMemberDrafts((prev) => ({
        ...prev,
        [updated.id]: {
          role: updated.role,
          positionLabel: updated.positionLabel ?? '',
          isBcn: updated.isBcn,
          status: updated.status,
        },
      }));
      setFeedback({ type: 'success', message: `Đã cập nhật phân quyền cho ${updated.email}.` });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi lưu thành viên.' });
    } finally {
      setSavingMemberId(null);
    }
  }

  function openMemberProfileEditor(member: AdminMemberRecord) {
    if (editingProfileMemberId === member.id) {
      setEditingProfileMemberId(null);
      return;
    }
    setEditingProfileMemberId(member.id);
    setProfileDraft({
      fullName: member.fullName,
      cohortClassMajor: member.cohortClassMajor ?? '',
      school: member.school ?? '',
      department: member.department ?? '',
      bio: member.bio ?? '',
    });
  }

  async function handleSaveMemberProfile(memberId: string) {
    const trimmedName = profileDraft.fullName.trim();
    if (trimmedName.length < 2) {
      setFeedback({ type: 'error', message: 'Họ và tên phải có ít nhất 2 ký tự.' });
      return;
    }

    setSavingMemberId(memberId);
    setFeedback(null);
    try {
      const response = await fetch(`/api/admin/members/${memberId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: trimmedName,
          cohortClassMajor: profileDraft.cohortClassMajor.trim() || null,
          school: profileDraft.school.trim() || null,
          department: profileDraft.department.trim() || null,
          bio: profileDraft.bio.trim() || null,
        }),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        member?: AdminMemberRecord;
        error?: string;
      };
      if (!response.ok || !result.ok || !result.member) {
        setFeedback({ type: 'error', message: result.error ?? 'Không thể cập nhật hồ sơ.' });
        return;
      }

      const updated = result.member;
      setMembers((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      setEditingProfileMemberId(null);
      setFeedback({
        type: 'success',
        message: `Đã cập nhật hồ sơ thành viên ${updated.email}.`,
      });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi lưu hồ sơ thành viên.' });
    } finally {
      setSavingMemberId(null);
    }
  }

  async function handleResetMemberOverrides(member: AdminMemberRecord) {
    setSavingMemberId(member.id);
    setFeedback(null);
    try {
      const response = await fetch(`/api/admin/members/${member.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resetOverrides: true }),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        member?: AdminMemberRecord;
        error?: string;
      };
      if (!response.ok || !result.ok || !result.member) {
        setFeedback({
          type: 'error',
          message: result.error ?? 'Không thể đặt lại trạng thái theo Sheet.',
        });
        return;
      }
      const updated = result.member;
      setMembers((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      setMemberDrafts((prev) => ({
        ...prev,
        [updated.id]: {
          role: updated.role,
          positionLabel: updated.positionLabel ?? '',
          isBcn: updated.isBcn,
          status: updated.status,
        },
      }));
      setFeedback({
        type: 'success',
        message: `Đã bật lại chế độ đồng bộ theo Sheet cho ${updated.email}.`,
      });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi đặt lại đồng bộ Sheet.' });
    } finally {
      setSavingMemberId(null);
    }
  }

  async function handleReviewMemberProfile(memberId: string, decision: 'approve' | 'reject') {
    setSavingMemberId(memberId);
    setFeedback(null);
    try {
      const note = reviewNotes[memberId]?.trim() || null;
      const response = await fetch(`/api/admin/members/${memberId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, note }),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        member?: AdminMemberRecord;
        error?: string;
      };
      if (!response.ok || !result.ok || !result.member) {
        setFeedback({
          type: 'error',
          message: result.error ?? 'Không thể xử lý duyệt hồ sơ thành viên.',
        });
        return;
      }

      const updated = result.member;
      setMembers((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      setReviewNotes((prev) => {
        const next = { ...prev };
        delete next[memberId];
        return next;
      });
      setFeedback({
        type: 'success',
        message:
          decision === 'approve'
            ? `Đã duyệt cập nhật hồ sơ cho ${updated.email}.`
            : `Đã từ chối đề xuất cập nhật hồ sơ của ${updated.email}.`,
      });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi duyệt hồ sơ thành viên.' });
    } finally {
      setSavingMemberId(null);
    }
  }

  async function handleRevokeEditor(member: AdminMemberRecord) {
    setSavingMemberId(member.id);
    setFeedback(null);
    try {
      const response = await fetch(`/api/admin/members/${member.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'member' }),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        member?: AdminMemberRecord;
        error?: string;
      };
      if (!response.ok || !result.ok || !result.member) {
        setFeedback({
          type: 'error',
          message: result.error ?? 'Không thể hủy quyền Editor.',
        });
        return;
      }
      const updated = result.member;
      setMembers((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      setMemberDrafts((prev) => ({
        ...prev,
        [updated.id]: {
          role: updated.role,
          positionLabel: updated.positionLabel ?? '',
          isBcn: updated.isBcn,
          status: updated.status,
        },
      }));
      setFeedback({
        type: 'success',
        message: `Đã hủy quyền Editor của ${updated.email} (đưa về Member).`,
      });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi hủy quyền Editor.' });
    } finally {
      setSavingMemberId(null);
    }
  }

  const pendingReviewCount = members.filter(
    (m) => m.profileReviewStatus === 'pending' && Boolean(m.pendingProfile),
  ).length;
  const completedProfileCount = members.filter((m) => Boolean(m.profileCompletedAt)).length;
  const pendingProfileCount = members.length - completedProfileCount;

  const filteredMembers = members.filter((m) => {
    if (
      profileFilter === 'pending_review' &&
      !(m.profileReviewStatus === 'pending' && Boolean(m.pendingProfile))
    ) {
      return false;
    }
    if (profileFilter === 'completed' && !m.profileCompletedAt) return false;
    if (profileFilter === 'pending' && m.profileCompletedAt) return false;

    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      m.email.toLowerCase().includes(q) ||
      m.fullName.toLowerCase().includes(q) ||
      (m.department ?? '').toLowerCase().includes(q) ||
      (m.cohortClassMajor ?? '').toLowerCase().includes(q) ||
      (m.school ?? '').toLowerCase().includes(q) ||
      (m.bio ?? '').toLowerCase().includes(q) ||
      (m.positionLabel ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[var(--ink-primary)]">
              Đồng bộ Google Sheets Whitelist
            </h2>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              Sheet chuẩn 7 cột (STT | EMAIL | HỌ VÀ TÊN | CHỨC VỤ | BAN | LỚP | TRƯỜNG):
              mặc định vai trò Member, tự động bật BCN cho mọi chức vụ khác Thành viên
              (Chủ nhiệm, PCN, Trưởng/Phó ban...), rời Sheet sẽ chuyển Cựu thành viên (Alumni),
              và giữ nguyên các chỉnh sửa ghi đè thủ công.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSyncWhitelist}
            disabled={isSyncing}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-[var(--brand-on-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isSyncing ? 'Đang đồng bộ...' : 'Đồng bộ danh sách'}</span>
          </button>
        </div>

        {syncLogs.length > 0 ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-[var(--ink-secondary)]">
                  <th className="py-2 pr-3 font-semibold">Thời gian</th>
                  <th className="py-2 pr-3 font-semibold">Nguồn</th>
                  <th className="py-2 pr-3 font-semibold">Trạng thái</th>
                  <th className="py-2 pr-3 font-semibold">Thêm</th>
                  <th className="py-2 pr-3 font-semibold">Cập nhật</th>
                  <th className="py-2 pr-3 font-semibold">Chuyển Alumni</th>
                  <th className="py-2 font-semibold">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {syncLogs.slice(0, 8).map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 pr-3 text-[var(--ink-secondary)]">
                      {new Date(log.createdAt).toLocaleString('vi-VN')}
                    </td>
                    <td className="py-2 pr-3 font-medium">
                      {log.triggeredBy === 'manual' ? 'Thủ công' : 'Cron'}
                    </td>
                    <td className="py-2 pr-3">
                      <span
                        className={`rounded-full px-2 py-0.5 font-semibold ${
                          log.status === 'success'
                            ? 'bg-[var(--status-success-soft)] text-[var(--status-success)]'
                            : 'bg-[var(--status-danger-soft)] text-[var(--status-danger)]'
                        }`}
                      >
                        {log.status === 'success' ? 'Thành công' : 'Thất bại'}
                      </span>
                    </td>
                    <td className="py-2 pr-3">{log.addedCount}</td>
                    <td className="py-2 pr-3">{log.updatedCount}</td>
                    <td className="py-2 pr-3">{log.movedToAlumniCount}</td>
                    <td className="py-2 text-[var(--status-danger)]">{log.errorMessage ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      {/* Members table */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--ink-primary)]">
              Quản lý Thành viên &amp; Phân quyền ({filteredMembers.length})
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              Theo dõi thành viên tự xác nhận hồ sơ khi đăng nhập lần đầu hoặc thêm thủ công.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAddMember((prev) => !prev)}
              aria-expanded={showAddMember}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary-ink)]"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>{showAddMember ? 'Đóng form thêm' : 'Thêm thành viên thủ công'}</span>
            </button>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm email, họ tên, lớp, ban, mô tả..."
              aria-label="Tìm thành viên"
              className={`${cmsInputClass} max-w-xs`}
            />
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-2">
          {(
            [
              { key: 'all', label: `Tất cả (${members.length})` },
              {
                key: 'pending_review',
                label: `Chờ duyệt bổ sung (${pendingReviewCount})`,
              },
              { key: 'completed', label: `Đã xác nhận hồ sơ (${completedProfileCount})` },
              { key: 'pending', label: `Chờ xác nhận (${pendingProfileCount})` },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={profileFilter === item.key}
              onClick={() => setProfileFilter(item.key)}
              className={`min-h-[44px] cursor-pointer rounded-lg border px-3 text-xs font-semibold transition-colors ${
                profileFilter === item.key
                  ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary-ink)]'
                  : item.key === 'pending_review' && pendingReviewCount > 0
                    ? 'border-[var(--status-warning)]/50 bg-[var(--status-warning-soft)] text-[var(--status-warning)] hover:border-[var(--status-warning)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {showAddMember ? (
          <form
            onSubmit={handleCreateMember}
            className="mb-5 space-y-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-4"
          >
            <p className="text-sm font-bold text-[var(--ink-primary)]">
              Thêm thành viên thủ công (đánh dấu ghi đè để không bị Google Sheets xóa)
            </p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <input
                type="email"
                required
                value={addEmail}
                onChange={(e) => setAddEmail(e.target.value)}
                placeholder="Email UET / VNU hoặc Gmail *"
                aria-label="Email thành viên mới"
                className={cmsInputClass}
              />
              <input
                type="text"
                value={addFullName}
                onChange={(e) => setAddFullName(e.target.value)}
                placeholder="Họ và tên (có thể để trống)"
                aria-label="Họ tên thành viên mới"
                className={cmsInputClass}
              />
              <input
                type="text"
                value={addCohortClassMajor}
                onChange={(e) => setAddCohortClassMajor(e.target.value)}
                placeholder="Lớp / Khóa / Ngành (VD: K68-CS1)"
                aria-label="Khóa lớp ngành thành viên mới"
                className={cmsInputClass}
              />
              <input
                type="text"
                value={addSchool}
                onChange={(e) => setAddSchool(e.target.value)}
                placeholder="Trường (VD: ĐH Công nghệ - ĐHQGHN)"
                aria-label="Trường thành viên mới"
                className={cmsInputClass}
              />
              <input
                type="text"
                list="admin-dept-suggestions"
                value={addDepartment}
                onChange={(e) => setAddDepartment(e.target.value)}
                placeholder="Ban / Tiểu ban"
                aria-label="Ban hoạt động thành viên mới"
                className={cmsInputClass}
              />
              <datalist id="admin-dept-suggestions">
                {MEMBER_DEPARTMENT_SUGGESTIONS.map((dept) => (
                  <option key={dept} value={dept} />
                ))}
              </datalist>
              <input
                type="text"
                value={addPositionLabel}
                onChange={(e) => setAddPositionLabel(e.target.value)}
                placeholder="Chức vụ hiển thị (VD: Thành viên)"
                aria-label="Chức vụ thành viên mới"
                className={cmsInputClass}
              />
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Quyền thành viên mới"
                  value={addRole}
                  onChange={(e) => setAddRole(e.target.value as MemberRole)}
                  className={`${cmsInputClass} flex-1`}
                >
                  <option value="member">Member</option>
                  <option value="editor">Editor</option>
                </select>
                <select
                  aria-label="Trạng thái thành viên mới"
                  value={addStatus}
                  onChange={(e) => setAddStatus(e.target.value as 'active' | 'alumni')}
                  className={`${cmsInputClass} flex-1`}
                >
                  <option value="active">Active</option>
                  <option value="alumni">Alumni</option>
                </select>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-medium text-[var(--ink-primary)]">
                <input
                  type="checkbox"
                  checked={addIsBcn}
                  onChange={(e) => setAddIsBcn(e.target.checked)}
                  className="h-4 w-4"
                />
                <span>Thành viên Ban Chủ nhiệm (BCN)</span>
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddMember(false)}
                  className="min-h-[44px] cursor-pointer rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isAddingMember}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-4 text-xs font-semibold text-[var(--brand-on-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>{isAddingMember ? 'Đang thêm...' : 'Thêm vào danh sách'}</span>
                </button>
              </div>
            </div>
          </form>
        ) : null}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] text-xs uppercase text-[var(--ink-secondary)]">
                <th className="py-2.5 pr-3">Thành viên</th>
                <th className="py-2.5 pr-3">Quyền (Role)</th>
                <th className="py-2.5 pr-3">Chức vụ hiển thị</th>
                <th className="py-2.5 pr-3">BCN</th>
                <th className="py-2.5 pr-3">Trạng thái</th>
                <th className="py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-[var(--ink-secondary)]">
                    <p>Không tìm thấy thành viên phù hợp với bộ lọc hiện tại.</p>
                    {(searchQuery || profileFilter !== 'all') ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setProfileFilter('all');
                        }}
                        className="mt-3 inline-flex min-h-[44px] cursor-pointer items-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--brand-primary)]"
                      >
                        Xóa bộ lọc
                      </button>
                    ) : null}
                  </td>
                </tr>
              ) : null}
              {filteredMembers.map((member) => {
                const rowDraft = memberDrafts[member.id] ?? {
                  role: member.role,
                  positionLabel: member.positionLabel ?? '',
                  isBcn: member.isBcn,
                  status: member.status,
                };
                const isRowSaving = savingMemberId === member.id;

                return (
                  <tr key={member.id} className="align-top">
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-[var(--ink-primary)]">
                        {member.fullName || 'Chưa cập nhật tên'}
                      </p>
                      <p className="text-xs text-[var(--ink-secondary)]">{member.email}</p>
                      <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
                        <span
                          className={`rounded px-1.5 py-0.5 font-medium ${
                            member.profileCompletedAt
                              ? 'bg-[var(--status-success-soft)] text-[var(--status-success)]'
                              : 'bg-[var(--status-warning-soft)] text-[var(--status-warning)]'
                          }`}
                        >
                          {member.profileCompletedAt
                            ? 'Đã xác nhận hồ sơ'
                            : 'Chờ xác nhận lần đầu'}
                        </span>
                        {member.cohortClassMajor ? (
                          <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[var(--ink-primary)] ring-1 ring-[var(--border-hairline)]">
                            {member.cohortClassMajor}
                          </span>
                        ) : null}
                        {member.school ? (
                          <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[var(--ink-primary)] ring-1 ring-[var(--border-hairline)]">
                            {member.school}
                          </span>
                        ) : null}
                        {member.department ? (
                          <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[var(--ink-secondary)] ring-1 ring-[var(--border-hairline)]">
                            {member.department}
                          </span>
                        ) : null}
                        {member.profileReviewStatus === 'pending' ? (
                          <span className="rounded bg-[var(--status-warning-soft)] px-1.5 py-0.5 font-semibold text-[var(--status-warning)]">
                            Chờ duyệt bổ sung
                          </span>
                        ) : member.profileReviewStatus === 'approved' ? (
                          <span className="rounded bg-[var(--status-success-soft)] px-1.5 py-0.5 font-medium text-[var(--status-success)]">
                            Đã duyệt bổ sung
                          </span>
                        ) : member.profileReviewStatus === 'rejected' ? (
                          <span className="rounded bg-[var(--status-danger-soft)] px-1.5 py-0.5 font-medium text-[var(--status-danger)]">
                            Từ chối bổ sung
                          </span>
                        ) : null}
                        {member.roleOverride ||
                        member.statusOverride ||
                        member.positionOverride ? (
                          <span className="rounded bg-[var(--brand-primary-soft)] px-1.5 py-0.5 font-medium text-[var(--brand-primary-ink)]">
                            Ghi đè thủ công
                          </span>
                        ) : null}
                      </div>
                      {member.bio ? (
                        <p className="mt-1.5 max-w-xs whitespace-pre-line text-xs leading-relaxed text-[var(--ink-secondary)]">
                          {member.bio}
                        </p>
                      ) : null}
                      <MemberPendingReviewCard
                        member={member}
                        isRowSaving={isRowSaving}
                        reviewNote={reviewNotes[member.id] ?? ''}
                        onChangeReviewNote={(note) =>
                          setReviewNotes((prev) => ({
                            ...prev,
                            [member.id]: note,
                          }))
                        }
                        onReview={handleReviewMemberProfile}
                      />
                      {editingProfileMemberId === member.id ? (
                        <MemberInlineProfileEditor
                          member={member}
                          profileDraft={profileDraft}
                          setProfileDraft={setProfileDraft}
                          isRowSaving={isRowSaving}
                          onSave={handleSaveMemberProfile}
                          onCancel={() => setEditingProfileMemberId(null)}
                        />
                      ) : null}
                    </td>

                    <td className="py-3 pr-3">
                      <select
                        aria-label={`Quyền của ${member.email}`}
                        value={rowDraft.role}
                        disabled={!admin.isRoot && member.role === 'editor'}
                        onChange={(e) =>
                          setMemberDrafts((prev) => ({
                            ...prev,
                            [member.id]: {
                              ...rowDraft,
                              role: e.target.value as MemberRole,
                            },
                          }))
                        }
                        className={cmsInputClass}
                      >
                        <option value="member" disabled={!admin.isRoot && member.role === 'editor'}>
                          Member
                        </option>
                        <option value="editor">Editor</option>
                      </select>
                      {!admin.isRoot && member.role === 'editor' ? (
                        <p className="mt-1 text-[11px] text-[var(--ink-tertiary)]">
                          Chỉ Admin gốc mới hủy được Editor
                        </p>
                      ) : null}
                    </td>

                    <td className="py-3 pr-3">
                      <input
                        type="text"
                        aria-label={`Chức vụ của ${member.email}`}
                        value={rowDraft.positionLabel}
                        onChange={(e) =>
                          setMemberDrafts((prev) => ({
                            ...prev,
                            [member.id]: { ...rowDraft, positionLabel: e.target.value },
                          }))
                        }
                        placeholder="VD: Trưởng ban Kỹ thuật"
                        className={cmsInputClass}
                      />
                    </td>

                    <td className="py-3 pr-3">
                      <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 text-xs font-medium">
                        <input
                          type="checkbox"
                          checked={rowDraft.isBcn}
                          onChange={(e) =>
                            setMemberDrafts((prev) => ({
                              ...prev,
                              [member.id]: { ...rowDraft, isBcn: e.target.checked },
                            }))
                          }
                          className="h-4 w-4"
                        />
                        <span>BCN</span>
                      </label>
                    </td>

                    <td className="py-3 pr-3">
                      <select
                        aria-label={`Trạng thái của ${member.email}`}
                        value={rowDraft.status}
                        onChange={(e) =>
                          setMemberDrafts((prev) => ({
                            ...prev,
                            [member.id]: {
                              ...rowDraft,
                              status: e.target.value as MemberStatus,
                            },
                          }))
                        }
                        className={cmsInputClass}
                      >
                        <option value="active">Đang hoạt động (Active)</option>
                        <option value="alumni">Cựu thành viên (Alumni)</option>
                        <option value="locked">Bị khóa (Locked)</option>
                      </select>
                    </td>

                    <td className="py-3 text-right">
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          disabled={isRowSaving}
                          onClick={() => openMemberProfileEditor(member)}
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-teal)] disabled:opacity-60"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{editingProfileMemberId === member.id ? 'Đóng' : 'Sửa hồ sơ'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isRowSaving}
                          onClick={() => handleSaveMember(member.id)}
                          className="min-h-[44px] rounded-xl bg-[var(--brand-primary)] px-3.5 text-xs font-semibold text-[var(--brand-on-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
                        >
                          Lưu
                        </button>
                        {admin.isRoot && member.role === 'editor' ? (
                          <button
                            type="button"
                            disabled={isRowSaving}
                            onClick={() => handleRevokeEditor(member)}
                            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-xl border border-[var(--status-danger)]/40 bg-[var(--status-danger-soft)] px-3 text-xs font-semibold text-[var(--status-danger)] hover:opacity-90 disabled:opacity-60"
                          >
                            <span>Hủy Editor</span>
                          </button>
                        ) : null}
                        {(member.roleOverride ||
                          member.statusOverride ||
                          member.positionOverride) &&
                        !(member.role === 'editor' && !admin.isRoot) ? (
                          <button
                            type="button"
                            disabled={isRowSaving}
                            onClick={() => handleResetMemberOverrides(member)}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--ink-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-teal)] disabled:opacity-60"
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Đồng bộ lại theo Sheet</span>
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
