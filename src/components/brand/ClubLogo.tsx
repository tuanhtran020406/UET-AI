type ClubLogoProps = {
  className?: string;
  showSubtext?: boolean;
};

/**
 * Single-source brand logo component for UET AI.
 * Renders the official club emblem from `public/images/uet-ai-logo.png`.
 */
export function ClubLogo({ className = '', showSubtext = false }: ClubLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`.trim()}>
      <img
        src="/images/uet-ai-logo.png"
        alt=""
        width={40}
        height={40}
        decoding="async"
        aria-hidden="true"
        className="h-10 w-10 shrink-0 rounded-full object-contain"
      />
      <span className="flex flex-col leading-none">
        <span className="text-base font-bold tracking-tight text-[#1E293B]">
          UET <span className="text-[var(--brand-primary)]">AI</span>
        </span>
        {showSubtext ? (
          <span className="mt-0.5 text-[11px] font-medium text-[#475569]">
            ĐH Công nghệ - ĐHQGHN
          </span>
        ) : null}
      </span>
    </span>
  );
}
