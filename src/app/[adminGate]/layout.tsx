import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { isMatchingAdminGateSegment } from '@/modules/admin-portal/gate';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Cổng quản trị hệ thống',
  robots: { index: false, follow: false },
};

export default async function AdminGateLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ adminGate: string }>;
}>) {
  const { adminGate } = await params;

  if (!isMatchingAdminGateSegment(adminGate)) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <div className="fixed right-4 bottom-4 z-40">
        <ThemeToggle className="shadow-[var(--shadow-popover)]" />
      </div>
      {children}
    </div>
  );
}
