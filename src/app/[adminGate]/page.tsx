import { redirect } from 'next/navigation';
import { AdminLoginForm } from '@/components/admin/AdminLoginForm';
import { getCoreAdminSession } from '@/modules/admin-auth/session';

export const dynamic = 'force-dynamic';

export default async function AdminGateLoginPage({
  params,
}: {
  params: Promise<{ adminGate: string }>;
}) {
  const { adminGate } = await params;
  const session = await getCoreAdminSession().catch(() => null);

  if (session) {
    redirect(`/${adminGate}/dashboard`);
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <AdminLoginForm gateSegment={adminGate} />
    </main>
  );
}
