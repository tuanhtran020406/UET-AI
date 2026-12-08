import Link from 'next/link';
import { ArrowRight, Award, Gamepad2 } from 'lucide-react';
import { BentoCard } from '@/components/ui/BentoCard';
import { PROJECT_CATEGORY_LABELS, sanitizeExternalHttpUrl } from '@/modules/pages/view-helpers';
import type { ProjectRecord } from '@/modules/projects/schemas';

type ProjectCardProps = {
  project: ProjectRecord;
};

/**
 * Editorial card for AI projects, research monographs, awards, and interactive games.
 * Uses a stretched heading link so the card has 1 primary tab stop while keeping `Chơi ngay` raised.
 */
export function ProjectCard({ project }: ProjectCardProps) {
  const playUrl = project.category === 'game' ? sanitizeExternalHttpUrl(project.demoOrPlayUrl) : null;

  return (
    <BentoCard
      as="article"
      hoverable={false}
      className="group relative flex h-full flex-col overflow-hidden transition-[transform,border-color,box-shadow] duration-200 [&:hover:not(:has([data-external-cta]:hover))]:-translate-y-0.5 [&:hover:not(:has([data-external-cta]:hover))]:border-[var(--border-strong)] [&:hover:not(:has([data-external-cta]:hover))]:shadow-[var(--shadow-card-hover)]"
    >
      {project.coverImageUrl ? (
        <div className="aspect-[16/9] overflow-hidden border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
          <img
            src={project.coverImageUrl}
            alt={project.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-[&:hover:not(:has([data-external-cta]:hover))]:scale-[1.02]"
          />
        </div>
      ) : null}

      <div className="flex flex-1 flex-col p-6">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-medium">
          <span className="inline-flex items-center gap-1 rounded-[6px] bg-[var(--brand-teal-soft)] px-2.5 py-0.5 text-[var(--brand-teal)]">
            {project.category === 'game' ? (
              <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : null}
            {project.category === 'award' ? (
              <Award className="h-3.5 w-3.5" aria-hidden="true" />
            ) : null}
            <span>{PROJECT_CATEGORY_LABELS[project.category]}</span>
          </span>
          <span className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-0.5 font-mono text-xs tabular-nums text-[var(--ink-secondary)]">
            {project.year}
          </span>
          {project.awardRank ? (
            <span className="rounded-full border border-[var(--accent-gold)]/30 bg-[var(--accent-gold-soft)] px-2.5 py-0.5 text-[var(--accent-gold-ink)]">
              {project.awardRank}
            </span>
          ) : null}
        </div>

        <h3 className="text-xl font-semibold leading-snug tracking-tight text-[var(--ink-primary)]">
          <Link
            href={`/du-an/${project.slug}`}
            className="transition-colors after:absolute after:inset-0 hover:text-[var(--brand-teal)]"
          >
            {project.title}
          </Link>
        </h3>

        {project.summary ? (
          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
            {project.summary}
          </p>
        ) : null}

        {project.authorsText ? (
          <p className="mt-3 text-xs text-[var(--ink-secondary)]">
            <span className="font-medium text-[var(--ink-primary)]">Thực hiện:</span>{' '}
            {project.authorsText}
          </p>
        ) : null}

        {project.venueOrCompetition ? (
          <p className="mt-1 text-xs text-[var(--ink-tertiary)]">{project.venueOrCompetition}</p>
        ) : null}

        {project.domainTags.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {project.domainTags.slice(0, 2).map((tag) => (
              <span
                key={tag}
                className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-xs text-[var(--ink-secondary)]"
              >
                {tag}
              </span>
            ))}
          </div>
        ) : null}

        <div className="mt-auto flex flex-wrap items-center gap-3 pt-4">
          {playUrl ? (
            <a
              href={playUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-external-cta="true"
              className="relative z-10 inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] bg-[var(--brand-primary)] px-4 text-sm font-semibold text-[var(--brand-on-primary)] transition-colors hover:bg-[var(--brand-primary-hover)]"
            >
              <Gamepad2 className="h-4 w-4" aria-hidden="true" />
              <span>Chơi ngay</span>
            </a>
          ) : null}

          <span
            aria-hidden="true"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--brand-teal)] transition-colors group-[&:hover:not(:has([data-external-cta]:hover))]:text-[var(--brand-teal-hover)]"
          >
            <span>Chi tiết</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>
      </div>
    </BentoCard>
  );
}
