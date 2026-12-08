import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { getClubSettings } from '@/modules/club/repository';
import { resolveSafeAdminGateSegment } from '@/modules/admin-portal/gate';
import { resolveLogoContestViewer } from '@/modules/logo-contest/auth';
import { toSiteFooterSettings } from '@/modules/pages/view-helpers';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Cuộc thi Thiết kế Logo CLB UET AI',
  robots: { index: false, follow: false },
};

/**
 * Authenticated plugin shell layout for `/events/logo-contest`.
 * Enforces login and locked-member guards before rendering shared Core header/footer.
 */
export default async function LogoContestLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const viewer = await resolveLogoContestViewer();

  if (!viewer.admin && !viewer.member) {
    redirect('/dang-nhap?next=%2Fevents%2Flogo-contest');
  }

  if (!viewer.admin && viewer.member?.status === 'locked') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4 py-12 text-[var(--ink-primary)]">
        <div className="w-full max-w-md rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-center sm:p-8">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--status-danger-soft)] text-[var(--status-danger)]">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
            Tài khoản đã bị khóa
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
            Tài khoản thành viên đã bị khóa, vui lòng liên hệ BCN để được hỗ trợ.
          </p>
          <div className="mt-6 flex justify-center">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] bg-[var(--brand-primary)] px-5 text-sm font-semibold text-[var(--brand-on-primary)] transition-colors hover:bg-[var(--brand-primary-hover)]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Quay lại Trang chủ</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const settings = await getClubSettings().catch(() => null);
  const footerSettings = settings ? toSiteFooterSettings(settings) : {};
  const headerAdmin = viewer.admin
    ? {
        username: viewer.admin.username,
        isRoot: viewer.admin.isRoot,
        dashboardHref: `/${resolveSafeAdminGateSegment()}/dashboard`,
      }
    : null;

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <SiteHeader member={viewer.member} admin={headerAdmin} />
      <main id="main-content" className="flex-1">{children}</main>
      <SiteFooter settings={footerSettings} />
    </div>
  );
}
