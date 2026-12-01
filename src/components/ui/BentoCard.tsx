import type { ReactNode } from 'react';

type BentoCardProps = {
  children: ReactNode;
  className?: string;
  surface?: 'white' | 'muted';
  hoverable?: boolean;
  as?: 'div' | 'article' | 'section';
};

/**
 * Shared Bento Grid card container for Light Mode showcase sections.
 */
export function BentoCard({
  children,
  className = '',
  surface = 'white',
  hoverable = true,
  as: Component = 'div',
}: BentoCardProps) {
  const surfaceClass = surface === 'muted' ? 'bg-[#F8FAFC]' : 'bg-[#FFFFFF]';
  const hoverClass = hoverable
    ? 'transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-[0_10px_28px_-14px_rgba(2,132,199,0.28)]'
    : '';

  return (
    <Component
      className={`rounded-2xl border border-slate-200 ${surfaceClass} ${hoverClass} ${className}`.trim()}
    >
      {children}
    </Component>
  );
}
