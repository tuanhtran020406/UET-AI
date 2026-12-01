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
  const selfAccount = await repo.findById(admin.adminId).catch(() => null);

  if (!selfAccount || !selfAccount.isActive) {
    redirect(`/${adminGate}`);
  }

  const service = createAdminAuthService(repo);

  const [members, syncLogs, adminAccounts] = await Promise.all([
    listAdminMembers().catch(() => []),
    listWhitelistSyncLogs().catch(() => []),
    admin.isRoot
      ? service.listAdminAccounts(admin).catch(() => [] as PublicAdminAccount[])
      : Promise.resolve(null),
  ]);

  return (
    <AdminDashboardClient
      gateSegment={adminGate}
      admin={admin}
      initialTotpEnabled={Boolean(selfAccount.totpEnabled)}
      initialHasRecoveryQuestions={Boolean(
        selfAccount.securityQuestions && selfAccount.securityQuestions.length === 3,
      )}
      initialMembers={members}
      initialSyncLogs={syncLogs}
      initialAdminAccounts={adminAccounts}
    />
  );
}
