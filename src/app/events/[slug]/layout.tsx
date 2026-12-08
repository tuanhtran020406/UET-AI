import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { getClubSettings } from '@/modules/club/repository';
import { resolveSafeAdminGateSegment } from '@/modules/admin-portal/gate';
import { toSiteFooterSettings } from '@/modules/pages/view-helpers';
import { getCoreAdminSession, getCoreMemberSession } from '@/modules/plugins';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Sự kiện chuyên đề nội bộ',
  robots: { index: false, follow: false },
};

export default async function EventPluginLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}>) {
  const { slug } = await params;

  const [admin, member] = await Promise.all([
    getCoreAdminSession().catch(() => null),
    getCoreMemberSession().catch(() => null),
  ]);

  if (!admin && !member) {
    redirect(`/dang-nhap?next=${encodeURIComponent(`/events/${slug}`)}`);
  }

  if (!admin && member?.status === 'locked') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-12 text-[#1E293B]">
        <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 text-center shadow-sm sm:p-8">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold text-[#1E293B]">Tài khoản đã bị khóa</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#475569]">
            Tài khoản thành viên đã bị khóa, vui lòng liên hệ BCN để được hỗ trợ.
          </p>
          <div className="mt-6 flex justify-center">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Quay lại Trang chủ</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const settings = await getClubSettings();
  const headerAdmin = admin
    ? {
        username: admin.username,
        isRoot: admin.isRoot,
        dashboardHref: `/${resolveSafeAdminGateSegment()}/dashboard`,
      }
    : null;

  return (
    <div className="flex min-h-screen flex-col bg-[#FFFFFF] text-[#1E293B]">
      <SiteHeader member={member} admin={headerAdmin} />
      <main className="flex-1">{children}</main>
      <SiteFooter settings={toSiteFooterSettings(settings)} />
    </div>
  );
}
