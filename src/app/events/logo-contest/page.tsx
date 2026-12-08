import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, Lock } from 'lucide-react';
import { LogoContestClient } from '@/components/logo-contest/LogoContestClient';
import { resolveLogoContestViewer } from '@/modules/logo-contest/auth';
import { logoContestService } from '@/modules/logo-contest/service';
import {
  DEFAULT_CONTEST_SLUG,
  LogoContestError,
  type LogoContestWorkspaceDTO,
} from '@/modules/logo-contest/types';

export const dynamic = 'force-dynamic';

const CONTEST_SLUG_RE = /^[a-z0-9-]+$/;

/**
 * SSR entry page for `/events/logo-contest`.
 * Enforces alumni/active phase gating on the server so blocked viewers receive zero contest HTML.
 */
export default async function LogoContestPage({
  searchParams,
}: {
  searchParams?: Promise<{ slug?: string | string[] }>;
}) {
  const viewer = await resolveLogoContestViewer();
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const rawSlug =
    typeof resolvedSearchParams?.slug === 'string' ? resolvedSearchParams.slug.trim() : '';
  const targetSlug =
    rawSlug && CONTEST_SLUG_RE.test(rawSlug) ? rawSlug : DEFAULT_CONTEST_SLUG;

  let workspace: LogoContestWorkspaceDTO;
  try {
    workspace = await logoContestService.getWorkspace(targetSlug, viewer);
  } catch (error) {
    if (error instanceof LogoContestError) {
      if (error.status === 401) {
        redirect('/dang-nhap?next=%2Fevents%2Flogo-contest');
      }

      return (
        <section className="mx-auto flex min-h-[60vh] max-w-2xl items-center justify-center px-4 py-12 sm:px-6">
          <div className="w-full rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-center sm:p-8">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary-ink)]">
              <Lock className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
              {error.status === 403 ? 'Không có quyền truy cập' : 'Không thể tải cuộc thi'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
              {error.message}
            </p>
            <div className="mt-6 flex justify-center">
              <Link
                href="/su-kien"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] bg-[var(--brand-primary)] px-5 text-sm font-semibold text-[var(--brand-on-primary)] transition-colors hover:bg-[var(--brand-primary-hover)]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Quay lại Sự kiện</span>
              </Link>
            </div>
          </div>
        </section>
      );
    }

    throw error;
  }

  return <LogoContestClient initialWorkspace={workspace} />;
}
