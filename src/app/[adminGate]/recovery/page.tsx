import { AdminRecoveryForm } from '@/components/admin/AdminRecoveryForm';
import { createSupabaseAdminAccountRepo } from '@/modules/admin-auth/service';

export const dynamic = 'force-dynamic';

async function safeGetRootQuestionPrompts(): Promise<string[]> {
  try {
    const repo = createSupabaseAdminAccountRepo();
    const root = await repo.findRootAdmin();
    if (!root?.securityQuestions || root.securityQuestions.length !== 3) {
      return [];
    }
    // Expose only question text prompts — never answer hashes.
    return root.securityQuestions.map((item) => item.question);
  } catch {
    return [];
  }
}

export default async function AdminGateRecoveryPage({
  params,
}: {
  params: Promise<{ adminGate: string }>;
}) {
  const { adminGate } = await params;
  const securityQuestionPrompts = await safeGetRootQuestionPrompts();

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <AdminRecoveryForm
        gateSegment={adminGate}
        securityQuestionPrompts={securityQuestionPrompts}
      />
    </main>
  );
}
