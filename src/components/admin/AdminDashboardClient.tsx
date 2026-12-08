'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogOut, Shield, ShieldCheck, Users, X } from 'lucide-react';
import type { PublicAdminAccount } from '@/modules/admin-auth/service';
import type {
  AdminMemberRecord,
  WhitelistSyncLogRecord,
} from '@/modules/admin-portal/gate';
import { MembersManagementTab } from './MembersManagementTab';
import { SecurityAccountsTab } from './SecurityAccountsTab';
import type {
  AdminDashboardClientProps,
  AdminFeedbackState,
  DashboardTab,
} from './admin-types';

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
  const [feedback, setFeedback] = useState<AdminFeedbackState | null>(null);
  const [members, setMembers] = useState<AdminMemberRecord[]>(initialMembers);
  const [syncLogs, setSyncLogs] = useState<WhitelistSyncLogRecord[]>(initialSyncLogs);
  const [totpEnabled, setTotpEnabled] = useState(initialTotpEnabled);
  const [hasRecoveryQuestions, setHasRecoveryQuestions] = useState(initialHasRecoveryQuestions);
  const [adminAccounts, setAdminAccounts] = useState<PublicAdminAccount[] | null>(
    initialAdminAccounts,
  );

  async function handleLogout() {
    setFeedback(null);
    try {
      const response = await fetch('/api/admin/auth/logout', { method: 'POST' });
      if (!response.ok) {
        setFeedback({ type: 'error', message: 'Không thể đăng xuất lúc này. Vui lòng thử lại.' });
        return;
      }
      router.push(`/${gateSegment}`);
      router.refresh();
    } catch {
      setFeedback({ type: 'error', message: 'Lỗi kết nối khi đăng xuất.' });
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg-subtle)] text-[var(--ink-primary)]">
      {/* Header */}
      <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-teal)]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-lg font-bold text-[var(--ink-primary)]">
                Cổng Quản Trị Hệ Thống
              </h1>
              <p className="text-xs text-[var(--ink-secondary)]">
                Đăng nhập với: <strong>{admin.username}</strong> ·{' '}
                {admin.isRoot ? 'Root Admin (Toàn quyền)' : 'Sub-admin'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/quan-tri"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--ink-primary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-teal)]"
            >
              Mở Editor CMS
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--ink-secondary)] hover:bg-[var(--status-danger-soft)] hover:text-[var(--status-danger)]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Tabs */}
        <div className="flex flex-wrap gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2">
          <button
            type="button"
            onClick={() => setActiveTab('members')}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
              activeTab === 'members'
                ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]'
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
                ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <Shield className="h-4 w-4" aria-hidden="true" />
            <span>Bảo mật &amp; Tài khoản</span>
          </button>
        </div>

        {feedback ? (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`fixed right-4 bottom-16 z-50 flex w-[min(calc(100vw-2rem),28rem)] items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-[var(--shadow-popover)] ${
              feedback.type === 'success'
                ? 'border-[var(--status-success)]/30 bg-[var(--status-success-soft)] text-[var(--status-success)]'
                : 'border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] text-[var(--status-danger)]'
            }`}
          >
            <span>{feedback.message}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Đóng thông báo"
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg hover:bg-black/10"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {activeTab === 'members' ? (
          <MembersManagementTab
            admin={admin}
            members={members}
            setMembers={setMembers}
            syncLogs={syncLogs}
            setSyncLogs={setSyncLogs}
            setFeedback={setFeedback}
          />
        ) : null}

        {activeTab === 'security' ? (
          <SecurityAccountsTab
            admin={admin}
            totpEnabled={totpEnabled}
            setTotpEnabled={setTotpEnabled}
            hasRecoveryQuestions={hasRecoveryQuestions}
            setHasRecoveryQuestions={setHasRecoveryQuestions}
            adminAccounts={adminAccounts}
            setAdminAccounts={setAdminAccounts}
            setFeedback={setFeedback}
          />
        ) : null}
      </main>
    </div>
  );
}
