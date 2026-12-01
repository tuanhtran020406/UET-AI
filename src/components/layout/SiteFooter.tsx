import { Mail, MapPin } from 'lucide-react';
import { ClubLogo } from '@/components/brand/ClubLogo';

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

function sanitizeExternalHttpUrl(rawUrl: string | null | undefined): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function normalizeEmail(rawEmail: string | null | undefined): string | null {
  const trimmed = rawEmail?.trim();
  if (!trimmed || !trimmed.includes('@')) return null;
  return trimmed;
}

/**
 * Shared public footer displaying UET AI tagline, governing unit,
 * contact email, and non-empty social channels.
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

  return (
    <footer className="border-t border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          <div className="space-y-3">
            <ClubLogo />
            <p className="text-sm leading-relaxed text-[#475569]">{tagline}</p>
            {governingUnit ? (
              <p className="text-xs leading-relaxed text-[#475569]">
                <span className="font-semibold text-[#1E293B]">Đơn vị chủ quản:</span>{' '}
                {governingUnit}
              </p>
            ) : null}
          </div>

          {contactEmail || addressText ? (
            <div className="space-y-2.5 text-sm">
              <h2 className="text-xs font-semibold tracking-wider text-[#1E293B] uppercase">
                Liên hệ
              </h2>
              {contactEmail ? (
                <p>
                  <a
                    href={`mailto:${contactEmail}`}
                    className="inline-flex min-h-[44px] items-center gap-2 text-sm text-[#475569] transition-colors hover:text-[var(--brand-primary)]"
                  >
                    <Mail className="h-4 w-4 shrink-0 text-[var(--brand-primary)]" aria-hidden="true" />
                    <span>{contactEmail}</span>
                  </a>
                </p>
              ) : null}
              {addressText ? (
                <p className="flex items-start gap-2 text-sm leading-relaxed text-[#475569]">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-primary)]" aria-hidden="true" />
                  <span>{addressText}</span>
                </p>
              ) : null}
            </div>
          ) : null}

          {socialLinks.length > 0 ? (
            <div className="space-y-2.5 text-sm">
              <h2 className="text-xs font-semibold tracking-wider text-[#1E293B] uppercase">
                Kênh cộng đồng
              </h2>
              <ul className="flex flex-wrap gap-2">
                {socialLinks.map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 text-sm font-medium text-[#1E293B] transition-colors hover:border-sky-200 hover:text-[var(--brand-primary)]"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div className="mt-8 border-t border-[#E2E8F0] pt-6 text-xs text-[#475569]">
          © {new Date().getFullYear()} UET AI — Câu lạc bộ Trí tuệ Nhân tạo, Trường Đại học Công nghệ - ĐHQGHN.
        </div>
      </div>
    </footer>
  );
}
