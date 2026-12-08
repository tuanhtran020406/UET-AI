import type { ReactNode } from 'react';

type BentoCardProps = {
  children: ReactNode;
  className?: string;
  surface?: 'white' | 'muted';
  hoverable?: boolean;
  as?: 'div' | 'article' | 'section';
};

/**
 * Shared Editorial Monograph card container supporting Light & Dark modes.
 * Flat by default with 1px hairline border; lifts subtly on hover when interactive.
 */
export function BentoCard({
  children,
  className = '',
  surface = 'white',
  hoverable = true,
  as: Component = 'div',
}: BentoCardProps) {
  const surfaceClass = surface === 'muted' ? 'bg-[var(--bg-subtle)]' : 'bg-[var(--bg-surface)]';
  const hoverClass = hoverable
    ? 'transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-card-hover)]'
    : '';

  return (
    <Component
      className={`rounded-[10px] border border-[var(--border-hairline)] ${surfaceClass} ${hoverClass} ${className}`.trim()}
    >
      {children}
    </Component>
  );
}
