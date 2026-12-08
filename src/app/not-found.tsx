import Link from 'next/link';
import { ArrowLeft, SearchX } from 'lucide-react';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { getClubSettings } from '@/modules/club/repository';
import { safeGetCoreMemberSession, safeGetSiteHeaderAdminContext } from '@/modules/pages/data';
import { toSiteFooterSettings } from '@/modules/pages/view-helpers';

export const dynamic = 'force-dynamic';

export default async function NotFoundPage() {
  const [member, admin, settings] = await Promise.all([
    safeGetCoreMemberSession(),
    safeGetSiteHeaderAdminContext(),
    getClubSettings(),
  ]);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <SiteHeader member={member} admin={admin} />

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-2xl flex-1 items-center justify-center px-4 py-16 sm:px-6"
      >
        <div className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-center sm:p-10">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary-ink)]">
            <SearchX className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.08em] text-[var(--brand-teal)]">
            404 · Không tìm thấy trang
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
            Trang bạn tìm kiếm không tồn tại
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
            Liên kết có thể đã được thay đổi, tạm ẩn hoặc không còn khả dụng trên cổng thông tin UET AI.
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
      </main>

      <SiteFooter settings={toSiteFooterSettings(settings)} />
    </div>
  );
}
