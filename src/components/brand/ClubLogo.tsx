type ClubLogoProps = {
  className?: string;
  showSubtext?: boolean;
};

/**
 * Single-source brand logo component for UET AI.
 * Renders the temporary club emblem inside a neutral light frame so it reads cleanly
 * on both Warm Paper (Light) and Nocturne (Dark) surfaces until replaced post-contest.
 */
export function ClubLogo({ className = '', showSubtext = false }: ClubLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`.trim()}>
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white p-0.5 ring-1 ring-[var(--border-hairline)]">
        <img
          src="/images/uet-ai-logo.png"
          alt=""
          width={36}
          height={36}
          decoding="async"
          aria-hidden="true"
          className="h-9 w-9 rounded-full object-contain"
        />
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-lg font-bold tracking-tight text-[var(--ink-primary)]">
          UET <span className="text-[var(--brand-teal)]">AI</span>
        </span>
        {showSubtext ? (
          <span className="mt-0.5 text-xs font-medium text-[var(--ink-secondary)]">
            ĐH Công nghệ - ĐHQGHN
          </span>
        ) : null}
      </span>
    </span>
  );
}
