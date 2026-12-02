'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, Menu, ShieldCheck, X } from 'lucide-react';
import { ClubLogo } from '@/components/brand/ClubLogo';
import { NotificationBell } from '@/components/layout/NotificationBell';
import type { CoreMemberSession } from '@/modules/auth/types';

type SiteHeaderProps = {
  member: CoreMemberSession | null;
};

const PUBLIC_NAV_LINKS = [
  { href: '/', label: 'Trang chủ' },
  { href: '/gioi-thieu', label: 'Giới thiệu' },
  { href: '/su-kien', label: 'Sự kiện' },
  { href: '/du-an', label: 'Dự án' },
  { href: '/doi-tac', label: 'Đối tác' },
] as const;

function isNavActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Shared public navigation header with exact 5 Vietnamese links,
 * member session controls, and accessible mobile drawer (>=44px targets).
 */
export function SiteHeader({ member }: SiteHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const canManageCms = member?.role === 'editor' && member.status === 'active';
  const displayName = member ? member.fullName.trim() || member.email : '';

  async function handleLogout() {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setMobileOpen(false);
      setIsLoggingOut(false);
      router.refresh();
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[#E2E8F0] bg-[#FFFFFF]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]"
          onClick={() => setMobileOpen(false)}
        >
          <ClubLogo showSubtext />
        </Link>

        <nav aria-label="Điều hướng chính" className="hidden items-center gap-1 md:flex">
          {PUBLIC_NAV_LINKS.map((item) => {
            const active = isNavActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex min-h-[44px] items-center rounded-lg px-3.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[var(--brand-soft)] text-[var(--brand-primary-hover)]'
                    : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#1E293B]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <NotificationBell isMember={member !== null && member.status !== 'locked'} />
          {member === null ? (
            <Link
              href="/dang-nhap"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)]"
            >
              Đăng nhập
            </Link>
          ) : (
            <>
              <span
                className="inline-flex min-h-[44px] max-w-[180px] items-center truncate rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm font-medium text-[#1E293B]"
                title={displayName}
              >
                {displayName}
              </span>
              {canManageCms ? (
                <Link
                  href="/quan-tri"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--brand-soft)] px-3.5 text-sm font-semibold text-[var(--brand-primary-hover)] transition-colors hover:bg-sky-100"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Quản trị</span>
                </Link>
              ) : null}
              <button
                type="button"
                onClick={handleLogout}
                disabled={isLoggingOut}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 text-sm font-medium text-[#475569] transition-colors hover:bg-[#F8FAFC] hover:text-[#1E293B] disabled:opacity-60"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>{isLoggingOut ? 'Đang thoát...' : 'Đăng xuất'}</span>
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 md:hidden">
          <NotificationBell isMember={member !== null && member.status !== 'locked'} />
          <button
            type="button"
            aria-expanded={mobileOpen}
            aria-controls="mobile-site-drawer"
            aria-label={mobileOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] text-[#1E293B] transition-colors hover:bg-[#F8FAFC]"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <div
          id="mobile-site-drawer"
          className="border-t border-[#E2E8F0] bg-[#FFFFFF] px-4 py-3 md:hidden"
        >
          <nav aria-label="Điều hướng di động" className="flex flex-col gap-1">
            {PUBLIC_NAV_LINKS.map((item) => {
              const active = isNavActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex min-h-[44px] items-center rounded-xl px-3.5 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[var(--brand-soft)] text-[var(--brand-primary-hover)]'
                      : 'text-[#1E293B] hover:bg-[#F8FAFC]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-3 flex flex-col gap-2 border-t border-[#E2E8F0] pt-3">
            {member === null ? (
              <Link
                href="/dang-nhap"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)]"
              >
                Đăng nhập
              </Link>
            ) : (
              <>
                <div className="flex min-h-[44px] items-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm font-medium text-[#1E293B]">
                  <span className="truncate">{displayName}</span>
                </div>
                {canManageCms ? (
                  <Link
                    href="/quan-tri"
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--brand-soft)] px-4 text-sm font-semibold text-[var(--brand-primary-hover)] transition-colors hover:bg-sky-100"
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    <span>Quản trị</span>
                  </Link>
                ) : null}
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-4 text-sm font-medium text-[#475569] transition-colors hover:bg-[#F8FAFC] hover:text-[#1E293B] disabled:opacity-60"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>{isLoggingOut ? 'Đang thoát...' : 'Đăng xuất'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}
