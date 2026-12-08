'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AlertCircle, LogOut, Menu, Shield, ShieldCheck, X } from 'lucide-react';
import { MemberOnboardingModal } from '@/components/auth/MemberOnboardingModal';
import { ClubLogo } from '@/components/brand/ClubLogo';
import { NotificationBell } from '@/components/layout/NotificationBell';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { needsMemberOnboarding, type CoreMemberSession } from '@/modules/auth/types';
import type { SiteHeaderAdminContext } from '@/modules/pages/data';

type SiteHeaderProps = {
  member: CoreMemberSession | null;
  admin?: SiteHeaderAdminContext | null;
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
 * Shared editorial navigation header with 5 Vietnamese links, Light/Dark toggle,
 * notification bell, accessible mobile drawer, Admin session return controls,
 * and self-service member profile editor trigger.
 */
export function SiteHeader({ member, admin = null }: SiteHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isAdminLoggingOut, setIsAdminLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const effectiveMember = admin ? null : member;
  const canViewNotifications = Boolean(
    admin || (effectiveMember !== null && effectiveMember.status !== 'locked'),
  );
  const canManageCms =
    Boolean(admin) || (effectiveMember?.role === 'editor' && effectiveMember.status === 'active');
  const displayName = effectiveMember
    ? effectiveMember.fullName.trim() || effectiveMember.email
    : '';
  const isBlockedOnboarding = needsMemberOnboarding(effectiveMember);

  useEffect(() => {
    if (!mobileOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    function handleMouseDown(event: MouseEvent) {
      const target = event.target as Node;
      const inDrawer = drawerRef.current?.contains(target) ?? false;
      const inMenuButton = menuButtonRef.current?.contains(target) ?? false;
      if (!inDrawer && !inMenuButton) {
        setMobileOpen(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleMouseDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [mobileOpen]);

  async function handleLogout() {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    setLogoutError(null);
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) {
        throw new Error(`Logout failed with status ${response.status}`);
      }
      setMobileOpen(false);
      router.refresh();
    } catch {
      setLogoutError('Không thể đăng xuất lúc này. Vui lòng kiểm tra kết nối và thử lại.');
    } finally {
      setIsLoggingOut(false);
    }
  }

  async function handleAdminLogout() {
    if (isAdminLoggingOut) return;
    setIsAdminLoggingOut(true);
    setLogoutError(null);
    try {
      const response = await fetch('/api/admin/auth/logout', { method: 'POST' });
      if (!response.ok) {
        throw new Error(`Admin logout failed with status ${response.status}`);
      }
      setMobileOpen(false);
      router.refresh();
    } catch {
      setLogoutError('Không thể đăng xuất phiên Admin lúc này. Vui lòng thử lại.');
    } finally {
      setIsAdminLoggingOut(false);
    }
  }

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link
            href="/"
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-[6px]"
            onClick={() => setMobileOpen(false)}
          >
            <ClubLogo showSubtext />
          </Link>

          <nav aria-label="Điều hướng chính" className="hidden items-center gap-1 lg:flex">
            {PUBLIC_NAV_LINKS.map((item) => {
              const active = isNavActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex min-h-[44px] items-center whitespace-nowrap rounded-[6px] px-3.5 text-sm transition-colors ${
                    active
                      ? 'bg-[var(--brand-primary-soft)] font-semibold text-[var(--brand-primary-ink)]'
                      : 'font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            {canViewNotifications ? <NotificationBell isMember={true} /> : null}

            <div className="hidden items-center gap-2 lg:flex">
              {effectiveMember !== null ? (
                <button
                  type="button"
                  onClick={() => setEditProfileOpen(true)}
                  title={
                    effectiveMember.profileReviewStatus === 'pending'
                      ? 'Hồ sơ bổ sung đang chờ Admin duyệt — bấm để xem hoặc sửa'
                      : effectiveMember.profileReviewStatus === 'rejected'
                        ? 'Đề xuất bổ sung bị từ chối — bấm để chỉnh sửa lại'
                        : 'Bấm để xem hoặc cập nhật thông tin thành viên'
                  }
                  className="inline-flex min-h-[44px] max-w-[210px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-sm font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary-ink)]"
                >
                  <span className="truncate">{displayName}</span>
                  {effectiveMember.profileReviewStatus === 'pending' ? (
                    <span className="shrink-0 rounded bg-[var(--status-warning-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--status-warning)]">
                      Chờ duyệt
                    </span>
                  ) : effectiveMember.profileReviewStatus === 'rejected' ? (
                    <span className="shrink-0 rounded bg-[var(--status-danger-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--status-danger)]">
                      Cần sửa
                    </span>
                  ) : null}
                </button>
              ) : null}

              {admin ? (
                <Link
                  href={admin.dashboardHref}
                  title={`Phiên Admin đang đăng nhập (${admin.username})`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-[var(--accent-gold)]/40 bg-[var(--accent-gold-soft)] px-3.5 text-sm font-semibold text-[var(--accent-gold-ink)] transition-colors hover:border-[var(--accent-gold)]"
                >
                  <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Admin · {admin.username}</span>
                </Link>
              ) : null}

              {canManageCms ? (
                <Link
                  href="/quan-tri"
                  className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-[6px] bg-[var(--brand-primary-soft)] px-3.5 text-sm font-semibold text-[var(--brand-primary-ink)] transition-colors hover:opacity-90"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Quản trị</span>
                </Link>
              ) : null}

              {effectiveMember === null && !admin ? (
                <Link
                  href="/dang-nhap"
                  className="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--brand-primary-ink)]"
                >
                  Đăng nhập
                </Link>
              ) : null}

              {effectiveMember !== null ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>{isLoggingOut ? 'Đang thoát...' : 'Đăng xuất'}</span>
                </button>
              ) : admin ? (
                <button
                  type="button"
                  onClick={handleAdminLogout}
                  disabled={isAdminLoggingOut}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>{isAdminLoggingOut ? 'Đang thoát...' : 'Thoát Admin'}</span>
                </button>
              ) : null}
            </div>

            <button
              ref={menuButtonRef}
              type="button"
              aria-expanded={mobileOpen}
              aria-controls="mobile-site-drawer"
              aria-label={mobileOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
              onClick={() => setMobileOpen((prev) => !prev)}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-subtle)] lg:hidden"
            >
              {mobileOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {logoutError ? (
          <div
            role="alert"
            className="border-t border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] px-4 py-2 text-xs font-medium text-[var(--status-danger)]"
          >
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 sm:px-2">
              <span className="inline-flex items-center gap-1.5">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{logoutError}</span>
              </span>
              <button
                type="button"
                onClick={() => setLogoutError(null)}
                aria-label="Đóng thông báo lỗi"
                className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-[6px] hover:bg-[var(--bg-surface)]/40"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}

        {mobileOpen ? (
          <div
            ref={drawerRef}
            id="mobile-site-drawer"
            className="absolute inset-x-0 top-full z-40 max-h-[calc(100dvh-4.5rem)] overflow-y-auto border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 shadow-[var(--shadow-popover)] lg:hidden"
          >
            <nav aria-label="Điều hướng di động" className="flex flex-col gap-1">
              {PUBLIC_NAV_LINKS.map((item) => {
                const active = isNavActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={`flex min-h-[44px] items-center rounded-[6px] px-3.5 text-sm transition-colors ${
                      active
                        ? 'bg-[var(--brand-primary-soft)] font-semibold text-[var(--brand-primary-ink)]'
                        : 'font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="mt-3 flex flex-col gap-2 border-t border-[var(--border-hairline)] pt-3">
              {effectiveMember !== null ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    setEditProfileOpen(true);
                  }}
                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 text-sm font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--brand-primary)]"
                >
                  <span className="truncate">{displayName}</span>
                  {effectiveMember.profileReviewStatus === 'pending' ? (
                    <span className="shrink-0 rounded bg-[var(--status-warning-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--status-warning)]">
                      Chờ duyệt
                    </span>
                  ) : effectiveMember.profileReviewStatus === 'rejected' ? (
                    <span className="shrink-0 rounded bg-[var(--status-danger-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--status-danger)]">
                      Cần sửa
                    </span>
                  ) : null}
                </button>
              ) : null}

              {admin ? (
                <Link
                  href={admin.dashboardHref}
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-[6px] border border-[var(--accent-gold)]/40 bg-[var(--accent-gold-soft)] px-4 text-sm font-semibold text-[var(--accent-gold-ink)]"
                >
                  <Shield className="h-4 w-4" aria-hidden="true" />
                  <span>Cổng Admin ({admin.username})</span>
                </Link>
              ) : null}

              {canManageCms ? (
                <Link
                  href="/quan-tri"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-[6px] bg-[var(--brand-primary-soft)] px-4 text-sm font-semibold text-[var(--brand-primary-ink)] transition-colors hover:opacity-90"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Quản trị CMS</span>
                </Link>
              ) : null}

              {effectiveMember === null && !admin ? (
                <Link
                  href="/dang-nhap"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] items-center justify-center rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  Đăng nhập
                </Link>
              ) : null}

              {effectiveMember !== null ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                  className="flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>{isLoggingOut ? 'Đang thoát...' : 'Đăng xuất'}</span>
                </button>
              ) : null}

              {admin ? (
                <button
                  type="button"
                  onClick={handleAdminLogout}
                  disabled={isAdminLoggingOut}
                  className="flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>{isAdminLoggingOut ? 'Đang thoát...' : 'Đăng xuất phiên Admin'}</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </header>
      {isBlockedOnboarding ? (
        <MemberOnboardingModal member={effectiveMember!} mode="onboarding" />
      ) : null}
      {!isBlockedOnboarding && effectiveMember && editProfileOpen ? (
        <MemberOnboardingModal
          member={effectiveMember}
          mode="edit"
          onClose={() => setEditProfileOpen(false)}
        />
      ) : null}
    </>
  );
}
