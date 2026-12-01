import Link from 'next/link';
import { ArrowRight, Award, Gamepad2 } from 'lucide-react';
import { BentoCard } from '@/components/ui/BentoCard';
import { PROJECT_CATEGORY_LABELS, sanitizeExternalHttpUrl } from '@/modules/pages/view-helpers';
import type { ProjectRecord } from '@/modules/projects/schemas';

type ProjectCardProps = {
  project: ProjectRecord;
};

/**
 * Shared Bento Grid card for AI projects, research, awards, and interactive games.
 */
export function ProjectCard({ project }: ProjectCardProps) {
  const playUrl = project.category === 'game' ? sanitizeExternalHttpUrl(project.demoOrPlayUrl) : null;

  return (
    <BentoCard as="article" className="flex h-full flex-col overflow-hidden">
      {project.coverImageUrl ? (
        <Link href={`/du-an/${project.slug}`} className="block aspect-[16/9] overflow-hidden bg-[#F8FAFC]">
          <img
            src={project.coverImageUrl}
            alt={project.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.02]"
          />
        </Link>
      ) : null}

      <div className="flex flex-1 flex-col p-5">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-medium">
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 text-[var(--brand-primary-hover)]">
            {project.category === 'game' ? (
              <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : null}
            {project.category === 'award' ? (
              <Award className="h-3.5 w-3.5" aria-hidden="true" />
            ) : null}
            <span>{PROJECT_CATEGORY_LABELS[project.category]}</span>
          </span>
          <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-[#475569]">
            {project.year}
          </span>
          {project.awardRank ? (
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-amber-800">
              {project.awardRank}
            </span>
          ) : null}
        </div>

        <h3 className="text-lg font-semibold leading-snug text-[#1E293B]">
          <Link
            href={`/du-an/${project.slug}`}
            className="transition-colors hover:text-[var(--brand-primary)]"
          >
            {project.title}
          </Link>
        </h3>

        {project.summary ? (
          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#475569]">
            {project.summary}
          </p>
        ) : null}

        {project.authorsText ? (
          <p className="mt-3 text-xs text-[#475569]">
            <span className="font-medium text-[#1E293B]">Thực hiện:</span> {project.authorsText}
          </p>
        ) : null}

        {project.venueOrCompetition ? (
          <p className="mt-1 text-xs text-[#475569]">{project.venueOrCompetition}</p>
        ) : null}

        {project.domainTags.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {project.domainTags.slice(0, 4).map((tag) => (
              <span
                key={tag}
                className="rounded-md bg-[#F8FAFC] px-2 py-0.5 text-xs text-[#475569]"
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
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)]"
            >
              <Gamepad2 className="h-4 w-4" aria-hidden="true" />
              <span>Chơi ngay</span>
            </a>
          ) : null}

          <Link
            href={`/du-an/${project.slug}`}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[var(--brand-primary)] transition-colors hover:text-[var(--brand-primary-hover)]"
          >
            <span>Chi tiết</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </BentoCard>
  );
}
