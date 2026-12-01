import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  ArrowLeft,
  Calendar,
  FolderGit2,
  LayoutDashboard,
  Settings,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { ClubLogo } from '@/components/brand/ClubLogo';
import { AuthError, requireEditorOrAdmin, type InternalViewer } from '@/modules/auth/guards';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Quản trị nội dung',
  description: 'Khu vực biên tập và quản trị nội dung dành cho Ban Chủ nhiệm / Editor UET AI.',
  robots: { index: false, follow: false },
};

const CMS_NAV_ITEMS = [
  { href: '/quan-tri', label: 'Tổng quan', icon: LayoutDashboard },
  { href: '/quan-tri/su-kien', label: 'Sự kiện', icon: Calendar },
  { href: '/quan-tri/du-an', label: 'Dự án & Trò chơi', icon: FolderGit2 },
  { href: '/quan-tri/cau-hinh', label: 'Cấu hình CLB', icon: Settings },
] as const;

export default async function QuanTriLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let actor: InternalViewer | null = null;
  let forbiddenMessage: string | null = null;

  try {
    actor = await requireEditorOrAdmin();
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.status === 401) {
        redirect('/dang-nhap?next=/quan-tri');
      }
      forbiddenMessage = error.message;
    } else {
      redirect('/dang-nhap?next=/quan-tri');
    }
  }

  if (forbiddenMessage || !actor) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-12 text-[#1E293B]">
        <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 text-center shadow-sm sm:p-8">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold text-[#1E293B]">Không có quyền truy cập CMS</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#475569]">
            {forbiddenMessage ??
              'Tài khoản hiện tại không có quyền biên tập nội dung. Vui lòng liên hệ Ban Chủ nhiệm nếu cần cấp quyền Editor.'}
          </p>
          <div className="mt-6 flex justify-center">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0284C7] px-5 text-sm font-semibold text-white hover:bg-[#0369A1]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Quay lại Trang chủ</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const actorLabel =
    actor.kind === 'admin'
      ? `Admin (${actor.admin.username})`
      : `${actor.member.fullName || actor.member.email} · Editor`;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B]">
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/quan-tri" className="inline-flex min-h-[44px] items-center">
              <ClubLogo />
            </Link>
            <span className="hidden rounded-full bg-[#E0F2FE] px-3 py-1 text-xs font-semibold text-[#0369A1] sm:inline-flex sm:items-center sm:gap-1">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Editor CMS</span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#475569] sm:inline-block">
              {actorLabel}
            </span>
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-sm font-medium text-[#475569] hover:text-[#1E293B]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Trang công khai</span>
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        <aside className="lg:col-span-3">
          <nav
            aria-label="Điều hướng CMS"
            className="flex flex-row gap-1.5 overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white p-2 lg:flex-col"
          >
            {CMS_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-xl px-3.5 text-sm font-medium text-[#475569] transition-colors hover:bg-[#E0F2FE]/60 hover:text-[#0369A1]"
                >
                  <Icon className="h-4 w-4 shrink-0 text-[#0284C7]" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </aside>

        <main className="min-w-0 lg:col-span-9">{children}</main>
      </div>
    </div>
  );
}
