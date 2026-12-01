import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AlertCircle, ArrowLeft, LockKeyhole } from 'lucide-react';
import { GoogleLoginButton } from '@/components/auth/GoogleLoginButton';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { BentoCard } from '@/components/ui/BentoCard';
import { sanitizeNextPath } from '@/modules/auth/redirect';
import { WHITELIST_REJECT_MESSAGE } from '@/modules/auth/types';
import { getClubSettings } from '@/modules/club/repository';
import { safeGetCoreMemberSession } from '@/modules/pages/data';
import { toSiteFooterSettings } from '@/modules/pages/view-helpers';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Đăng nhập thành viên',
  description: 'Đăng nhập bằng tài khoản Google dành cho thành viên Câu lạc bộ UET AI.',
  robots: { index: false, follow: false },
};

type LoginErrorCode = 'not_whitelisted' | 'locked' | 'oauth_failed';

function resolveLoginErrorMessage(errorParam: string | undefined): string | null {
  switch (errorParam as LoginErrorCode | undefined) {
    case 'not_whitelisted':
      return WHITELIST_REJECT_MESSAGE;
    case 'locked':
      return 'Tài khoản thành viên đã bị khóa, vui lòng liên hệ BCN.';
    case 'oauth_failed':
      return 'Đăng nhập Google chưa thành công hoặc phiên đã hết hạn. Vui lòng thử lại.';
    default:
      return null;
  }
}

export default async function DangNhapPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const safeNext = sanitizeNextPath(resolvedSearchParams.next);
  const errorMessage = resolveLoginErrorMessage(resolvedSearchParams.error);

  const [member, settings] = await Promise.all([safeGetCoreMemberSession(), getClubSettings()]);

  if (!errorMessage && member && member.status !== 'locked') {
    redirect(safeNext);
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#FFFFFF] text-[#1E293B]">
      <SiteHeader member={member} />

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <div className="w-full max-w-md space-y-6">
          <BentoCard hoverable={false} className="p-6 sm:p-8">
            <div className="mb-6 space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-soft)] px-3 py-1 text-xs font-semibold text-[var(--brand-primary-hover)]">
                <LockKeyhole className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cổng thành viên nội bộ</span>
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-[#1E293B]">
                Đăng nhập thành viên UET AI
              </h1>
              <p className="text-sm leading-relaxed text-[#475569]">
                Sử dụng tài khoản Google đã được Ban Chủ nhiệm CLB cấp quyền trong danh sách thành
                viên để truy cập sự kiện và tài liệu nội bộ.
              </p>
            </div>

            {errorMessage ? (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
            ) : null}

            <GoogleLoginButton nextPath={safeNext} />

            <div className="mt-6 border-t border-[#E2E8F0] pt-4">
              <Link
                href="/"
                className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-[#475569] transition-colors hover:text-[var(--brand-primary)]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Quay lại Trang chủ</span>
              </Link>
            </div>
          </BentoCard>
        </div>
      </main>

      <SiteFooter settings={toSiteFooterSettings(settings)} />
    </div>
  );
}
