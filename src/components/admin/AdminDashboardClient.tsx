'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  KeyRound,
  LogOut,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { cmsInputClass } from '@/components/cms/cms-utils';
import type { PublicAdminAccount } from '@/modules/admin-auth/service';
import type {
  AdminMemberRecord,
  WhitelistSyncLogRecord,
} from '@/modules/admin-portal/gate';
import type { CoreAdminSession, MemberRole, MemberStatus } from '@/modules/auth/types';

type AdminDashboardClientProps = {
  gateSegment: string;
  admin: CoreAdminSession;
  initialTotpEnabled: boolean;
  initialHasRecoveryQuestions: boolean;
  initialMembers: AdminMemberRecord[];
  initialSyncLogs: WhitelistSyncLogRecord[];
  initialAdminAccounts: PublicAdminAccount[] | null;
};

type DashboardTab = 'members' | 'security';

type MemberRowDraft = {
  role: MemberRole;
  positionLabel: string;
  isBcn: boolean;
  status: MemberStatus;
};

/**
 * Interactive Hidden Admin Gate control panel:
 * 1) Whitelist Sync + Member RBAC Overrides
 * 2) Admin Security (Password, TOTP 2FA) + Root-only Recovery Config & Sub-admin CRUD
 */
export function AdminDashboardClient({
  gateSegment,
  admin,
  initialTotpEnabled,
  initialHasRecoveryQuestions,
  initialMembers,
  initialSyncLogs,
  initialAdminAccounts,
}: AdminDashboardClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<DashboardTab>('members');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  // Members & Whitelist Sync state
  const [members, setMembers] = useState<AdminMemberRecord[]>(initialMembers);
  const [syncLogs, setSyncLogs] = useState<WhitelistSyncLogRecord[]>(initialSyncLogs);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [savingMemberId, setSavingMemberId] = useState<string | null>(null);
  const [memberDrafts, setMemberDrafts] = useState<Record<string, MemberRowDraft>>(() => {
    const map: Record<string, MemberRowDraft> = {};
    for (const m of initialMembers) {
      map[m.id] = {
        role: m.role,
        positionLabel: m.positionLabel ?? '',
        isBcn: m.isBcn,
        status: m.status,
      };
    }
    return map;
  });

  // Security & Accounts state
  const [totpEnabled, setTotpEnabled] = useState(initialTotpEnabled);
  const [hasRecoveryQuestions, setHasRecoveryQuestions] = useState(initialHasRecoveryQuestions);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [totpSetup, setTotpSetup] = useState<{
    secret: string;
    otpauthUrl: string;
    qrDataUrl: string | null;
  } | null>(null);
  const [totpVerifyCode, setTotpVerifyCode] = useState('');
  const [disableTotpPassword, setDisableTotpPassword] = useState('');

  // Root-only states (strictly gated by admin.isRoot && initialAdminAccounts !== null)
  const [adminAccounts, setAdminAccounts] = useState<PublicAdminAccount[] | null>(
    initialAdminAccounts,
  );
  const [newSubUsername, setNewSubUsername] = useState('');
  const [newSubPassword, setNewSubPassword] = useState('');
  const [securityQuestions, setSecurityQuestions] = useState<
    Array<{ question: string; answer: string }>
  >([
    { question: '', answer: '' },
    { question: '', answer: '' },
    { question: '', answer: '' },
  ]);
  const [regenerateCodes, setRegenerateCodes] = useState(true);
  const [generatedRecoveryCodes, setGeneratedRecoveryCodes] = useState<string[] | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  function syncDraftsFromMembers(nextMembers: AdminMemberRecord[]) {
    const nextDrafts: Record<string, MemberRowDraft> = {};
    for (const m of nextMembers) {
      nextDrafts[m.id] = {
        role: m.role,
        positionLabel: m.positionLabel ?? '',
        isBcn: m.isBcn,
        status: m.status,
      };
    }
    setMemberDrafts(nextDrafts);
  }

  async function refreshMembersAndLogs() {
    const response = await fetch('/api/admin/members', { cache: 'no-store' });
    const result = (await response.json()) as {
      ok?: boolean;
      members?: AdminMemberRecord[];
      syncLogs?: WhitelistSyncLogRecord[];
    };
    if (response.ok && result.ok && result.members) {
      setMembers(result.members);
      syncDraftsFromMembers(result.members);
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

  async function handleLogout() {
    await fetch('/api/admin/auth/logout', { method: 'POST' });
    router.push(`/${gateSegment}`);
    router.refresh();
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setIsBusy(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/admin/auth/security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'change_password',
          currentPassword,
          newPassword,
        }),
      });
      const result = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) {
        setFeedback({ type: 'error', message: result.error ?? 'Không thể đổi mật khẩu.' });
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setFeedback({ type: 'success', message: 'Đã đổi mật khẩu quản trị thành công.' });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi đổi mật khẩu.' });
    } finally {
      setIsBusy(false);
    }
  }

  async function handleGenerateTotp() {
    setIsBusy(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/admin/auth/security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate_totp_setup' }),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        secret?: string;
        otpauthUrl?: string;
        error?: string;
      };
      if (!response.ok || !result.ok || !result.secret || !result.otpauthUrl) {
        setFeedback({ type: 'error', message: result.error ?? 'Không thể khởi tạo TOTP.' });
        return;
      }

      let qrDataUrl: string | null = null;
      try {
        qrDataUrl = await QRCode.toDataURL(result.otpauthUrl, { width: 180, margin: 1 });
      } catch {
        qrDataUrl = null;
      }

      setTotpSetup({ secret: result.secret, otpauthUrl: result.otpauthUrl, qrDataUrl });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi khởi tạo TOTP.' });
    } finally {
      setIsBusy(false);
    }
  }

  async function handleEnableTotp(e: React.FormEvent) {
    e.preventDefault();
    if (!totpSetup) return;
    setIsBusy(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/admin/auth/security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'enable_totp',
          secret: totpSetup.secret,
          totpCode: totpVerifyCode.trim(),
        }),
      });
      const result = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) {
        setFeedback({ type: 'error', message: result.error ?? 'Mã TOTP không hợp lệ.' });
        return;
      }
      setTotpEnabled(true);
      setTotpSetup(null);
      setTotpVerifyCode('');
      setFeedback({ type: 'success', message: 'Đã kích hoạt xác thực 2 bước (TOTP 2FA).' });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi bật 2FA.' });
    } finally {
      setIsBusy(false);
    }
  }

  async function handleDisableTotp(e: React.FormEvent) {
    e.preventDefault();
    setIsBusy(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/admin/auth/security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'disable_totp',
          currentPassword: disableTotpPassword,
        }),
      });
      const result = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) {
        setFeedback({ type: 'error', message: result.error ?? 'Không thể tắt 2FA.' });
        return;
      }
      setTotpEnabled(false);
      setDisableTotpPassword('');
      setFeedback({ type: 'success', message: 'Đã tắt xác thực 2 bước (TOTP 2FA).' });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi tắt 2FA.' });
    } finally {
      setIsBusy(false);
    }
  }

  async function handleSaveRootRecovery(e: React.FormEvent) {
    e.preventDefault();
    setIsBusy(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/admin/auth/security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_root_recovery',
          securityQuestions,
          regenerateRecoveryCodes: regenerateCodes,
        }),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        recoveryCodes?: string[] | null;
        error?: string;
      };
      if (!response.ok || !result.ok) {
        setFeedback({
          type: 'error',
          message: result.error ?? 'Không thể lưu cấu hình khôi phục Root Admin.',
        });
        return;
      }

      setHasRecoveryQuestions(true);
      if (result.recoveryCodes && result.recoveryCodes.length > 0) {
        setGeneratedRecoveryCodes(result.recoveryCodes);
      }
      setFeedback({
        type: 'success',
        message: 'Đã cập nhật bộ câu hỏi bảo mật Root Admin.',
      });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi lưu cấu hình khôi phục.' });
    } finally {
      setIsBusy(false);
    }
  }

  async function handleCreateSubAdmin(e: React.FormEvent) {
    e.preventDefault();
    setIsBusy(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/admin/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: newSubUsername.trim(),
          password: newSubPassword,
        }),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        account?: PublicAdminAccount;
        error?: string;
      };
      if (!response.ok || !result.ok || !result.account) {
        setFeedback({ type: 'error', message: result.error ?? 'Không thể tạo Sub-admin.' });
        return;
      }
      const created = result.account;
      setAdminAccounts((prev) => (prev ? [...prev, created] : [created]));
      setNewSubUsername('');
      setNewSubPassword('');
      setFeedback({
        type: 'success',
        message: `Đã tạo tài khoản Sub-admin "${created.username}".`,
      });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi tạo Sub-admin.' });
    } finally {
      setIsBusy(false);
    }
  }

  async function handlePatchSubAdmin(
    accountId: string,
    body: { isActive?: boolean; resetTotp?: boolean },
    successMessage: string,
  ) {
    setIsBusy(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/admin/accounts/${accountId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        account?: PublicAdminAccount;
        error?: string;
      };
      if (!response.ok || !result.ok || !result.account) {
        setFeedback({ type: 'error', message: result.error ?? 'Không thể cập nhật Sub-admin.' });
        return;
      }
      const updated = result.account;
      setAdminAccounts((prev) =>
        prev ? prev.map((acc) => (acc.id === updated.id ? updated : acc)) : null,
      );
      setFeedback({ type: 'success', message: successMessage });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi cập nhật Sub-admin.' });
    } finally {
      setIsBusy(false);
    }
  }

  async function handleDeleteSubAdmin(account: PublicAdminAccount) {
    if (!window.confirm(`Xác nhận xóa vĩnh viễn Sub-admin "${account.username}"?`)) return;
    setIsBusy(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/admin/accounts/${account.id}`, { method: 'DELETE' });
      const result = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) {
        setFeedback({ type: 'error', message: result.error ?? 'Không thể xóa Sub-admin.' });
        return;
      }
      setAdminAccounts((prev) => (prev ? prev.filter((acc) => acc.id !== account.id) : null));
      setFeedback({ type: 'success', message: `Đã xóa Sub-admin "${account.username}".` });
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi xóa Sub-admin.' });
    } finally {
      setIsBusy(false);
    }
  }

  const filteredMembers = members.filter((m) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      m.email.toLowerCase().includes(q) ||
      m.fullName.toLowerCase().includes(q) ||
      (m.department ?? '').toLowerCase().includes(q) ||
      (m.positionLabel ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B]">
      {/* Header */}
      <header className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0284C7]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-lg font-bold text-[#1E293B]">Hidden Admin Gate</h1>
              <p className="text-xs text-[#475569]">
                Đăng nhập với: <strong>{admin.username}</strong> ·{' '}
                {admin.isRoot ? 'Root Admin (Toàn quyền)' : 'Sub-admin'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/quan-tri"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-sm font-medium text-[#1E293B] hover:border-[#0284C7] hover:text-[#0284C7]"
            >
              Mở Editor CMS
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-sm font-medium text-[#475569] hover:bg-red-50 hover:text-red-700"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Tabs */}
        <div className="flex flex-wrap gap-2 rounded-2xl border border-[#E2E8F0] bg-white p-2">
          <button
            type="button"
            onClick={() => setActiveTab('members')}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
              activeTab === 'members'
                ? 'bg-[#0284C7] text-white'
                : 'text-[#475569] hover:bg-[#F8FAFC]'
            }`}
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>Đồng bộ Whitelist &amp; Thành viên ({members.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
              activeTab === 'security'
                ? 'bg-[#0284C7] text-white'
                : 'text-[#475569] hover:bg-[#F8FAFC]'
            }`}
          >
            <Shield className="h-4 w-4" aria-hidden="true" />
            <span>Bảo mật &amp; Tài khoản</span>
          </button>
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

        {/* TAB 1: Members & Whitelist Sync */}
        {activeTab === 'members' ? (
          <div className="space-y-6">
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-[#1E293B]">
                    Đồng bộ Google Sheets Whitelist
                  </h2>
                  <p className="mt-1 text-xs text-[#475569]">
                    Tự động thêm thành viên mới, cập nhật thông tin và giữ nguyên các ghi đè thủ
                    công (`role_override`, `status_override`).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSyncWhitelist}
                  disabled={isSyncing}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0284C7] px-4 text-sm font-semibold text-white hover:bg-[#0369A1] disabled:opacity-60"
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
                      <tr className="border-b border-[#E2E8F0] text-[#475569]">
                        <th className="py-2 pr-3 font-semibold">Thời gian</th>
                        <th className="py-2 pr-3 font-semibold">Nguồn</th>
                        <th className="py-2 pr-3 font-semibold">Trạng thái</th>
                        <th className="py-2 pr-3 font-semibold">Thêm</th>
                        <th className="py-2 pr-3 font-semibold">Cập nhật</th>
                        <th className="py-2 pr-3 font-semibold">Chuyển Alumni</th>
                        <th className="py-2 font-semibold">Ghi chú</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {syncLogs.slice(0, 8).map((log) => (
                        <tr key={log.id}>
                          <td className="py-2 pr-3 text-[#475569]">
                            {new Date(log.createdAt).toLocaleString('vi-VN')}
                          </td>
                          <td className="py-2 pr-3 font-medium">
                            {log.triggeredBy === 'manual' ? 'Thủ công' : 'Cron'}
                          </td>
                          <td className="py-2 pr-3">
                            <span
                              className={`rounded-full px-2 py-0.5 font-semibold ${
                                log.status === 'success'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-red-50 text-red-700'
                              }`}
                            >
                              {log.status === 'success' ? 'Thành công' : 'Thất bại'}
                            </span>
                          </td>
                          <td className="py-2 pr-3">{log.addedCount}</td>
                          <td className="py-2 pr-3">{log.updatedCount}</td>
                          <td className="py-2 pr-3">{log.movedToAlumniCount}</td>
                          <td className="py-2 text-red-700">{log.errorMessage ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </section>

            {/* Members table */}
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold text-[#1E293B]">
                  Quản lý Thành viên &amp; Phân quyền ({filteredMembers.length})
                </h2>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm theo email, họ tên, ban..."
                  aria-label="Tìm thành viên"
                  className={`${cmsInputClass} max-w-xs`}
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-xs uppercase text-[#475569]">
                      <th className="py-2.5 pr-3">Thành viên</th>
                      <th className="py-2.5 pr-3">Quyền (Role)</th>
                      <th className="py-2.5 pr-3">Chức vụ hiển thị</th>
                      <th className="py-2.5 pr-3">BCN</th>
                      <th className="py-2.5 pr-3">Trạng thái</th>
                      <th className="py-2.5 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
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
                            <p className="font-semibold text-[#1E293B]">
                              {member.fullName || 'Chưa cập nhật tên'}
                            </p>
                            <p className="text-xs text-[#475569]">{member.email}</p>
                            <div className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
                              {member.department ? (
                                <span className="rounded bg-[#F8FAFC] px-1.5 py-0.5 text-[#475569] ring-1 ring-[#E2E8F0]">
                                  {member.department}
                                </span>
                              ) : null}
                              {member.roleOverride || member.statusOverride ? (
                                <span className="rounded bg-[#E0F2FE] px-1.5 py-0.5 font-medium text-[#0369A1]">
                                  Ghi đè thủ công
                                </span>
                              ) : null}
                            </div>
                          </td>

                          <td className="py-3 pr-3">
                            <select
                              aria-label={`Quyền của ${member.email}`}
                              value={rowDraft.role}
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
                              <option value="member">Member</option>
                              <option value="editor">Editor</option>
                            </select>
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
                                onClick={() => handleSaveMember(member.id)}
                                className="min-h-[44px] rounded-xl bg-[#0284C7] px-3.5 text-xs font-semibold text-white hover:bg-[#0369A1] disabled:opacity-60"
                              >
                                Lưu
                              </button>
                              {member.roleOverride || member.statusOverride ? (
                                <button
                                  type="button"
                                  disabled={isRowSaving}
                                  onClick={() => handleResetMemberOverrides(member)}
                                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#475569] hover:border-[#0284C7] hover:text-[#0284C7] disabled:opacity-60"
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
        ) : null}

        {/* TAB 2: Security & Accounts */}
        {activeTab === 'security' ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Own password change */}
              <form
                onSubmit={handleChangePassword}
                className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5"
              >
                <h2 className="text-base font-bold text-[#1E293B]">Đổi mật khẩu cá nhân</h2>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Mật khẩu hiện tại *"
                  className={cmsInputClass}
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mật khẩu mới (>= 8 ký tự) *"
                  className={cmsInputClass}
                />
                <button
                  type="submit"
                  disabled={isBusy}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0284C7] px-4 text-sm font-semibold text-white hover:bg-[#0369A1]"
                >
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  <span>Cập nhật mật khẩu</span>
                </button>
              </form>

              {/* Own TOTP 2FA */}
              <div className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-[#1E293B]">
                    Xác thực 2 bước (TOTP 2FA)
                  </h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      totpEnabled
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {totpEnabled ? 'Đang bật' : 'Chưa bật'}
                  </span>
                </div>

                {!totpEnabled ? (
                  totpSetup ? (
                    <form onSubmit={handleEnableTotp} className="space-y-3">
                      {totpSetup.qrDataUrl ? (
                        <div className="flex justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={totpSetup.qrDataUrl}
                            alt="Mã QR thiết lập TOTP"
                            className="h-40 w-40"
                          />
                        </div>
                      ) : null}
                      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                        <p className="font-semibold text-[#1E293B]">Khóa thủ công (Base32):</p>
                        <p className="mt-1 break-all font-mono text-[#0369A1]">
                          {totpSetup.secret}
                        </p>
                      </div>
                      <input
                        type="text"
                        required
                        inputMode="numeric"
                        value={totpVerifyCode}
                        onChange={(e) => setTotpVerifyCode(e.target.value)}
                        placeholder="Nhập mã 6 chữ số để xác nhận bật 2FA"
                        className={cmsInputClass}
                      />
                      <button
                        type="submit"
                        disabled={isBusy}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0284C7] px-4 text-sm font-semibold text-white hover:bg-[#0369A1]"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Xác nhận &amp; Bật 2FA</span>
                      </button>
                    </form>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-sm text-[#475569]">
                        Bảo vệ tài khoản quản trị bằng ứng dụng Google Authenticator hoặc Authy.
                      </p>
                      <button
                        type="button"
                        onClick={handleGenerateTotp}
                        disabled={isBusy}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0284C7] px-4 text-sm font-semibold text-white hover:bg-[#0369A1]"
                      >
                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                        <span>Thiết lập TOTP 2FA</span>
                      </button>
                    </div>
                  )
                ) : (
                  <form onSubmit={handleDisableTotp} className="space-y-3">
                    <p className="text-sm text-[#475569]">
                      Nhập mật khẩu hiện tại nếu muốn tắt TOTP 2FA cho tài khoản này.
                    </p>
                    <input
                      type="password"
                      required
                      value={disableTotpPassword}
                      onChange={(e) => setDisableTotpPassword(e.target.value)}
                      placeholder="Mật khẩu hiện tại *"
                      className={cmsInputClass}
                    />
                    <button
                      type="submit"
                      disabled={isBusy}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-red-200 bg-white px-4 text-sm font-semibold text-red-700 hover:bg-red-50"
                    >
                      <span>Tắt TOTP 2FA</span>
                    </button>
                  </form>
                )}
              </div>
            </div>

            {/* Strictly Root-Only sections */}
            {admin.isRoot && adminAccounts !== null ? (
              <div className="space-y-6">
                {/* Root 3 Security Questions & 8 Recovery Codes */}
                <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-[#1E293B]">
                        Cấu hình khôi phục Root Admin (Bàn giao nhiệm kỳ)
                      </h2>
                      <p className="text-xs text-[#475569]">
                        Trạng thái hiện tại:{' '}
                        <strong>
                          {hasRecoveryQuestions ? 'Đã cấu hình 3 câu hỏi' : 'Chưa cấu hình'}
                        </strong>
                      </p>
                    </div>
                  </div>

                  {generatedRecoveryCodes ? (
                    <div className="mb-5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                      <p className="font-bold">
                        8 mã khôi phục một lần (CHỈ HIỂN THỊ DUY NHẤT LẦN NÀY — hãy sao chép hoặc in
                        lưu trữ an toàn):
                      </p>
                      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {generatedRecoveryCodes.map((code) => (
                          <code
                            key={code}
                            className="rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-center font-mono text-xs font-bold"
                          >
                            {code}
                          </code>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <form onSubmit={handleSaveRootRecovery} className="space-y-4">
                    {[0, 1, 2].map((idx) => (
                      <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          required
                          value={securityQuestions[idx]?.question ?? ''}
                          onChange={(e) =>
                            setSecurityQuestions((prev) =>
                              prev.map((q, i) =>
                                i === idx ? { ...q, question: e.target.value } : q,
                              ),
                            )
                          }
                          placeholder={`Câu hỏi bảo mật #${idx + 1} *`}
                          className={cmsInputClass}
                        />
                        <input
                          type="text"
                          required
                          value={securityQuestions[idx]?.answer ?? ''}
                          onChange={(e) =>
                            setSecurityQuestions((prev) =>
                              prev.map((q, i) =>
                                i === idx ? { ...q, answer: e.target.value } : q,
                              ),
                            )
                          }
                          placeholder={`Câu trả lời #${idx + 1} *`}
                          className={cmsInputClass}
                        />
                      </div>
                    ))}

                    <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-medium text-[#1E293B]">
                      <input
                        type="checkbox"
                        checked={regenerateCodes}
                        onChange={(e) => setRegenerateCodes(e.target.checked)}
                        className="h-4 w-4"
                      />
                      <span>Tạo mới 8 mã khôi phục một lần (thay thế bộ mã cũ)</span>
                    </label>

                    <div>
                      <button
                        type="submit"
                        disabled={isBusy}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0284C7] px-5 text-sm font-semibold text-white hover:bg-[#0369A1]"
                      >
                        <KeyRound className="h-4 w-4" aria-hidden="true" />
                        <span>Lưu cấu hình khôi phục Root</span>
                      </button>
                    </div>
                  </form>
                </section>

                {/* Sub-admin management */}
                <section className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5">
                  <h2 className="text-base font-bold text-[#1E293B]">
                    Quản lý tài khoản Sub-admin (Chỉ Root Admin)
                  </h2>

                  <form
                    onSubmit={handleCreateSubAdmin}
                    className="grid grid-cols-1 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:grid-cols-3"
                  >
                    <input
                      type="text"
                      required
                      minLength={3}
                      value={newSubUsername}
                      onChange={(e) => setNewSubUsername(e.target.value)}
                      placeholder="Tên đăng nhập Sub-admin *"
                      className={cmsInputClass}
                    />
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={newSubPassword}
                      onChange={(e) => setNewSubPassword(e.target.value)}
                      placeholder="Mật khẩu (>= 8 ký tự) *"
                      className={cmsInputClass}
                    />
                    <button
                      type="submit"
                      disabled={isBusy}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0284C7] px-4 text-sm font-semibold text-white hover:bg-[#0369A1]"
                    >
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      <span>Tạo Sub-admin</span>
                    </button>
                  </form>

                  <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0]">
                    {adminAccounts.map((acc) => (
                      <div
                        key={acc.id}
                        className="flex flex-wrap items-center justify-between gap-3 p-4"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[#1E293B]">{acc.username}</span>
                            {acc.isRoot ? (
                              <span className="rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-xs font-semibold text-[#0369A1]">
                                Root Admin (Bất biến)
                              </span>
                            ) : (
                              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                                Sub-admin
                              </span>
                            )}
                            <span
                              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                                acc.isActive
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-red-50 text-red-700'
                              }`}
                            >
                              {acc.isActive ? 'Hoạt động' : 'Đã khóa'}
                            </span>
                            {acc.totpEnabled ? (
                              <span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs text-sky-700">
                                2FA Bật
                              </span>
                            ) : null}
                          </div>
                        </div>

                        {!acc.isRoot ? (
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handlePatchSubAdmin(
                                  acc.id,
                                  { isActive: !acc.isActive },
                                  `Đã ${acc.isActive ? 'khóa' : 'kích hoạt'} ${acc.username}.`,
                                )
                              }
                              className="min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#1E293B] hover:border-[#0284C7]"
                            >
                              {acc.isActive ? 'Khóa tài khoản' : 'Mở khóa'}
                            </button>
                            {acc.totpEnabled ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handlePatchSubAdmin(
                                    acc.id,
                                    { resetTotp: true },
                                    `Đã đặt lại 2FA cho ${acc.username}.`,
                                  )
                                }
                                className="min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#475569] hover:border-[#0284C7]"
                              >
                                Đặt lại 2FA
                              </button>
                            ) : null}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeleteSubAdmin(acc)}
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Xóa</span>
                            </button>
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            ) : null}
          </div>
        ) : null}
      </main>
    </div>
  );
}
