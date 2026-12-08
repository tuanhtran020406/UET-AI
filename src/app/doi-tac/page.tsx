import type { Metadata } from 'next';
import { Building2, ExternalLink, Mail, MapPin } from 'lucide-react';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { BentoCard } from '@/components/ui/BentoCard';
import { getClubSettings, listActivePartners } from '@/modules/club/repository';
import { safeGetCoreMemberSession, safeGetSiteHeaderAdminContext } from '@/modules/pages/data';
import { formatPartnerTypeLabel, sanitizeExternalHttpUrl, toSiteFooterSettings } from '@/modules/pages/view-helpers';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Đối tác',
  description:
    'Thông tin đối tác đồng hành, các mô hình hợp tác học thuật - doanh nghiệp và kênh liên hệ chính thức của UET AI.',
};

export default async function DoiTacPage() {
  const [member, admin] = await Promise.all([
    safeGetCoreMemberSession(),
    safeGetSiteHeaderAdminContext(),
  ]);
  const [settings, partners] = await Promise.all([getClubSettings(), listActivePartners()]);

  const contactEmail = settings.contactEmail?.trim() || null;
  const addressText = settings.addressText?.trim() || null;
  const governingUnitText = settings.governingUnitText?.trim() || null;

  const socialChannels = [
    { label: 'Facebook Fanpage', href: sanitizeExternalHttpUrl(settings.facebookUrl) },
    { label: 'GitHub', href: sanitizeExternalHttpUrl(settings.githubUrl) },
    { label: 'LinkedIn', href: sanitizeExternalHttpUrl(settings.linkedinUrl) },
    { label: 'YouTube', href: sanitizeExternalHttpUrl(settings.youtubeUrl) },
  ].filter((item): item is { label: string; href: string } => item.href !== null);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <SiteHeader member={member} admin={admin} />

      <main id="main-content" className="flex-1">
        <section className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
            <div className="max-w-3xl space-y-3">
              <h1 className="text-3xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-4xl">
                Đối tác & Liên hệ UET AI
              </h1>
              <p className="text-base leading-relaxed text-[var(--ink-secondary)]">
                Câu lạc bộ Trí tuệ Nhân tạo luôn sẵn sàng kết nối cùng các phòng thí nghiệm, doanh
                nghiệp công nghệ và tổ chức giáo dục trong các hoạt động nghiên cứu, chia sẻ tri
                thức và phát triển tài năng trẻ.
              </p>
            </div>
          </div>
        </section>

        {/* Conditional Partner Grid */}
        {partners.length > 0 ? (
          <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
            <h2 className="mb-6 text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
              Đơn vị & Đối tác đồng hành
            </h2>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {partners.map((partner) => {
                const websiteUrl = sanitizeExternalHttpUrl(partner.websiteUrl);
                return (
                  <BentoCard key={partner.id} className="flex h-full flex-col p-6">
                    <div className="flex items-center gap-3.5">
                      {partner.logoUrl ? (
                        <img
                          src={partner.logoUrl}
                          alt={partner.name}
                          loading="lazy"
                          className="h-12 w-12 shrink-0 rounded-[8px] border border-[var(--border-hairline)] bg-white object-contain p-1.5"
                        />
                      ) : (
                        <div
                          aria-hidden="true"
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] bg-[var(--brand-primary-soft)] text-[var(--brand-primary-ink)]"
                        >
                          <Building2 className="h-5 w-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="text-lg font-semibold tracking-tight text-[var(--ink-primary)]">
                          {partner.name}
                        </h3>
                        <p className="text-xs font-medium text-[var(--brand-teal)]">
                          {formatPartnerTypeLabel(partner.partnerType)}
                        </p>
                      </div>
                    </div>

                    {partner.description ? (
                      <p className="mt-4 text-sm leading-relaxed text-[var(--ink-secondary)]">
                        {partner.description}
                      </p>
                    ) : null}

                    {websiteUrl ? (
                      <div className="mt-auto pt-4">
                        <a
                          href={websiteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--brand-teal)] transition-colors hover:text-[var(--brand-teal-hover)]"
                        >
                          <span>Trang web đối tác</span>
                          <ExternalLink className="h-4 w-4" aria-hidden="true" />
                        </a>
                      </div>
                    ) : null}
                  </BentoCard>
                );
              })}
            </div>
          </section>
        ) : null}

        {/* Conditional Partnership Models */}
        {settings.partnershipModels.length > 0 ? (
          <section className="border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70">
            <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
              <div className="mb-6 max-w-2xl">
                <h2 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
                  Mô hình hợp tác đề xuất
                </h2>
                <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
                  Các hình thức đồng hành linh hoạt nhằm mang lại giá trị thiết thực cho sinh viên
                  và đối tác.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                {settings.partnershipModels.map((model, index) => (
                  <BentoCard
                    key={`${model.title}-${index}`}
                    surface="white"
                    hoverable={false}
                    className="p-6"
                  >
                    <h3 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
                      {model.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
                      {model.description}
                    </p>
                  </BentoCard>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {/* Static Contact Info */}
        <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <BentoCard surface="white" hoverable={false} className="p-6 sm:p-8">
            <h2 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
              Thông tin liên hệ chính thức
            </h2>
            <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
              Quý đối tác và tổ chức vui lòng liên hệ trực tiếp qua các kênh chính thức dưới đây.
            </p>

            <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="space-y-4">
                {contactEmail ? (
                  <div className="flex items-start gap-3">
                    <Mail
                      className="mt-1 h-5 w-5 shrink-0 text-[var(--brand-teal)]"
                      aria-hidden="true"
                    />
                    <div>
                      <a
                        href={`mailto:${contactEmail}`}
                        className="group inline-flex min-h-[44px] flex-col items-start justify-start"
                      >
                        <span className="text-xs font-semibold tracking-wider text-[var(--ink-secondary)] uppercase">
                          Email
                        </span>
                        <span className="mt-0.5 break-all text-base font-semibold text-[var(--ink-primary)] transition-colors group-hover:text-[var(--brand-teal)]">
                          {contactEmail}
                        </span>
                      </a>
                    </div>
                  </div>
                ) : null}

                {addressText ? (
                  <div className="flex items-start gap-3">
                    <MapPin
                      className="mt-1 h-5 w-5 shrink-0 text-[var(--brand-teal)]"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-xs font-semibold tracking-wider text-[var(--ink-secondary)] uppercase">
                        Địa chỉ
                      </p>
                      <p className="mt-0.5 text-sm leading-relaxed text-[var(--ink-primary)]">
                        {addressText}
                      </p>
                      {governingUnitText ? (
                        <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                          {governingUnitText}
                        </p>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>

              {socialChannels.length > 0 ? (
                <div className="space-y-3">
                  <p className="text-xs font-semibold tracking-wider text-[var(--ink-secondary)] uppercase">
                    Kênh truyền thông & Mã nguồn
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    {socialChannels.map((channel) => (
                      <a
                        key={channel.label}
                        href={channel.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--brand-teal)]"
                      >
                        <span>{channel.label}</span>
                        <ExternalLink className="h-3.5 w-3.5 text-[var(--ink-secondary)]" aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </BentoCard>
        </section>
      </main>

      <SiteFooter settings={toSiteFooterSettings(settings)} />
    </div>
  );
}
