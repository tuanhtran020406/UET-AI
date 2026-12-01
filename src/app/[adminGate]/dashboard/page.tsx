import { redirect } from 'next/navigation';
import { AdminDashboardClient } from '@/components/admin/AdminDashboardClient';
import {
  createAdminAuthService,
  createSupabaseAdminAccountRepo,
  type PublicAdminAccount,
} from '@/modules/admin-auth/service';
import {
  listAdminMembers,
  listWhitelistSyncLogs,
} from '@/modules/admin-portal/gate';
import { requireAdmin } from '@/modules/auth/guards';
import type { CoreAdminSession } from '@/modules/auth/types';

export const dynamic = 'force-dynamic';

export default async function AdminGateDashboardPage({
  params,
}: {
  params: Promise<{ adminGate: string }>;
}) {
  const { adminGate } = await params;

  let admin: CoreAdminSession;
  try {
    admin = await requireAdmin();
  } catch {
    redirect(`/${adminGate}`);
  }

  const repo = createSupabaseAdminAccountRepo();
  const service = createAdminAuthService(repo);

  const [members, syncLogs, selfAccount, adminAccounts] = await Promise.all([
    listAdminMembers().catch(() => []),
    listWhitelistSyncLogs().catch(() => []),
    repo.findById(admin.adminId).catch(() => null),
    admin.isRoot
      ? service.listAdminAccounts(admin).catch(() => [] as PublicAdminAccount[])
      : Promise.resolve(null),
  ]);

  if (selfAccount && !selfAccount.isActive) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-bold text-[#1E293B]">Tài khoản quản trị đã bị khóa</h1>
          <p className="mt-2 text-sm text-[#475569]">
            Tài khoản Sub-admin này đã bị Root Admin vô hiệu hóa.
          </p>
        </div>
      </main>
    );
  }

  return (
    <AdminDashboardClient
      gateSegment={adminGate}
      admin={admin}
      initialTotpEnabled={Boolean(selfAccount?.totpEnabled)}
      initialHasRecoveryQuestions={Boolean(
        selfAccount?.securityQuestions && selfAccount.securityQuestions.length === 3,
      )}
      initialMembers={members}
      initialSyncLogs={syncLogs}
      initialAdminAccounts={adminAccounts}
    />
  );
}
