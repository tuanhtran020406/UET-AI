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
import { MemberOnboardingModal } from '@/components/auth/MemberOnboardingModal';
import { ClubLogo } from '@/components/brand/ClubLogo';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { AuthError, requireEditorOrAdmin, type InternalViewer } from '@/modules/auth/guards';
import { needsMemberOnboarding } from '@/modules/auth/types';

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
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4 py-12 text-[var(--ink-primary)]">
        <div className="w-full max-w-md rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-center sm:p-8">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--status-danger-soft)] text-[var(--status-danger)]">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold text-[var(--ink-primary)]">
            Không có quyền truy cập CMS
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
            {forbiddenMessage ??
              'Tài khoản hiện tại không có quyền biên tập nội dung. Vui lòng liên hệ Ban Chủ nhiệm nếu cần cấp quyền Editor.'}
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

  const actorLabel =
    actor.kind === 'admin'
      ? `Admin (${actor.admin.username})`
      : `${actor.member.fullName || actor.member.email} · Editor`;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/quan-tri" className="inline-flex min-h-[44px] items-center">
              <ClubLogo />
            </Link>
            <span className="hidden rounded-full bg-[var(--brand-primary-soft)] px-3 py-1 text-xs font-semibold text-[var(--brand-primary-ink)] sm:inline-flex sm:items-center sm:gap-1">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Editor CMS</span>
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1.5 font-mono text-xs font-medium text-[var(--ink-secondary)] sm:inline-block">
              {actorLabel}
            </span>
            <ThemeToggle />
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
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
            className="flex flex-row gap-1.5 overflow-x-auto rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2 lg:flex-col"
          >
            {CMS_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-[6px] px-3.5 text-sm font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--brand-primary-soft)] hover:text-[var(--brand-primary-ink)]"
                >
                  <Icon className="h-4 w-4 shrink-0 text-[var(--brand-teal)]" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </aside>

        <main id="main-content" className="min-w-0 lg:col-span-9">{children}</main>
      </div>
      {actor.kind === 'member' && needsMemberOnboarding(actor.member) ? (
        <MemberOnboardingModal member={actor.member} />
      ) : null}
    </div>
  );
}
