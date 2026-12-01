import type { SVGProps } from 'react';

type ClubLogoProps = {
  className?: string;
  showSubtext?: boolean;
};

function ClubEmblem(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      {...props}
    >
      <rect width="36" height="36" rx="10" fill="var(--brand-primary)" />
      <path
        d="M11 23.5L18 10.5L25 23.5"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13.5 19.5H22.5"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="18" cy="10.5" r="2.1" fill="#E0F2FE" />
      <circle cx="11" cy="23.5" r="2.1" fill="#E0F2FE" />
      <circle cx="25" cy="23.5" r="2.1" fill="#E0F2FE" />
    </svg>
  );
}

/**
 * Single-source brand logo component for UET AI.
 * Uses CSS brand tokens so swapping in the final club mark is a one-file change.
 */
export function ClubLogo({ className = '', showSubtext = false }: ClubLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`.trim()}>
      <ClubEmblem className="h-9 w-9 shrink-0" />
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
