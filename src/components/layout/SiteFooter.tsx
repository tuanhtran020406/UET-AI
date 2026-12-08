import Link from 'next/link';
import { Mail, MapPin } from 'lucide-react';
import { ClubLogo } from '@/components/brand/ClubLogo';
import { sanitizeExternalHttpUrl } from '@/modules/pages/view-helpers';

export type SiteFooterSettings = {
  tagline?: string | null;
  governingUnitText?: string | null;
  contactEmail?: string | null;
  addressText?: string | null;
  facebookUrl?: string | null;
  githubUrl?: string | null;
  linkedinUrl?: string | null;
  youtubeUrl?: string | null;
};

type SiteFooterProps = {
  settings: SiteFooterSettings;
};

const FOOTER_NAV_LINKS = [
  { href: '/', label: 'Trang chủ' },
  { href: '/gioi-thieu', label: 'Giới thiệu' },
  { href: '/su-kien', label: 'Sự kiện' },
  { href: '/du-an', label: 'Dự án' },
  { href: '/doi-tac', label: 'Đối tác' },
] as const;

function normalizeEmail(rawEmail: string | null | undefined): string | null {
  const trimmed = rawEmail?.trim();
  if (!trimmed || !trimmed.includes('@')) return null;
  return trimmed;
}

/**
 * Shared editorial footer displaying UET AI tagline, governing unit,
 * quick internal navigation links, contact info, and social channels.
 */
export function SiteFooter({ settings }: SiteFooterProps) {
  const tagline =
    settings.tagline?.trim() || 'UET AI — Nơi kết nối tư duy học thuật và năng lực thực chiến.';
  const governingUnit = settings.governingUnitText?.trim();
  const addressText = settings.addressText?.trim();
  const contactEmail = normalizeEmail(settings.contactEmail);

  const socialLinks = [
    { label: 'Facebook Fanpage', href: sanitizeExternalHttpUrl(settings.facebookUrl) },
    { label: 'GitHub', href: sanitizeExternalHttpUrl(settings.githubUrl) },
    { label: 'LinkedIn', href: sanitizeExternalHttpUrl(settings.linkedinUrl) },
    { label: 'YouTube', href: sanitizeExternalHttpUrl(settings.youtubeUrl) },
  ].filter((item): item is { label: string; href: string } => item.href !== null);

  const visibleColumnsCount =
    2 + (contactEmail || addressText ? 1 : 0) + (socialLinks.length > 0 ? 1 : 0);
  const desktopGridClass =
    visibleColumnsCount >= 4
      ? 'lg:grid-cols-4'
      : visibleColumnsCount === 3
        ? 'lg:grid-cols-3'
        : 'lg:grid-cols-2';

  return (
    <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className={`grid grid-cols-1 gap-8 sm:grid-cols-2 ${desktopGridClass}`}>
          <div className="space-y-3">
            <ClubLogo />
            <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">{tagline}</p>
            {governingUnit ? (
              <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                <span className="font-semibold text-[var(--ink-primary)]">Đơn vị chủ quản:</span>{' '}
                {governingUnit}
              </p>
            ) : null}
          </div>

          <div className="space-y-2.5 text-sm">
            <h2 className="text-xs font-semibold tracking-wider text-[var(--ink-primary)] uppercase">
              Khám phá
            </h2>
            <ul className="space-y-0.5">
              {FOOTER_NAV_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="inline-flex min-h-[44px] items-center text-sm font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--brand-teal)]"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {contactEmail || addressText ? (
            <div className="space-y-2.5 text-sm">
              <h2 className="text-xs font-semibold tracking-wider text-[var(--ink-primary)] uppercase">
                Liên hệ
              </h2>
              {contactEmail ? (
                <p>
                  <a
                    href={`mailto:${contactEmail}`}
                    className="inline-flex min-h-[44px] items-center gap-2 text-sm text-[var(--ink-secondary)] transition-colors hover:text-[var(--brand-teal)]"
                  >
                    <Mail className="h-4 w-4 shrink-0 text-[var(--brand-teal)]" aria-hidden="true" />
                    <span className="min-w-0 break-all">{contactEmail}</span>
                  </a>
                </p>
              ) : null}
              {addressText ? (
                <p className="flex items-start gap-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-teal)]" aria-hidden="true" />
                  <span>{addressText}</span>
                </p>
              ) : null}
            </div>
          ) : null}

          {socialLinks.length > 0 ? (
            <div className="space-y-2.5 text-sm">
              <h2 className="text-xs font-semibold tracking-wider text-[var(--ink-primary)] uppercase">
                Kênh cộng đồng
              </h2>
              <ul className="flex flex-wrap gap-2">
                {socialLinks.map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-sm font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--brand-teal)]"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div className="mt-8 border-t border-[var(--border-hairline)] pt-6 text-xs text-[var(--ink-secondary)]">
          © {new Date().getFullYear()} UET AI — Câu lạc bộ Trí tuệ Nhân tạo, Trường Đại học Công nghệ - ĐHQGHN.
        </div>
      </div>
    </footer>
  );
}
