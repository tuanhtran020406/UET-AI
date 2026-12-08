'use client';

import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

export type ThemeMode = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'uet-ai-theme';

/**
 * Resolves the initial theme preference from stored value or system dark-mode media flag.
 */
export function resolveThemePreference(stored: string | null | undefined, prefersDark: boolean): ThemeMode {
  if (stored === 'light' || stored === 'dark') {
    return stored;
  }
  return prefersDark ? 'dark' : 'light';
}

/**
 * Returns the opposite theme mode when toggling.
 */
export function getNextTheme(current: ThemeMode): ThemeMode {
  return current === 'dark' ? 'light' : 'dark';
}

function readActiveTheme(): ThemeMode {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function applyTheme(mode: ThemeMode): void {
  const root = document.documentElement;
  root.dataset.theme = mode;
  root.style.colorScheme = mode;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Accessible Light/Dark mode toggle synced with `data-theme` on `<html>` and `localStorage`.
 * Uses CSS `dark:` variants for icons so SSR/first-paint never flashes the wrong glyph.
 */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setTheme(readActiveTheme());
    setMounted(true);
  }, []);

  function handleToggle() {
    const next = getNextTheme(readActiveTheme());
    setTheme(next);
    applyTheme(next);
  }

  const isDark = mounted && theme === 'dark';

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label="Chế độ giao diện tối"
      aria-pressed={mounted ? isDark : undefined}
      title="Bật hoặc tắt chế độ giao diện tối"
      className={`inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] ${className}`.trim()}
    >
      <Sun className="hidden h-4 w-4 text-[var(--accent-gold)] dark:block" aria-hidden="true" />
      <Moon className="block h-4 w-4 text-[var(--brand-primary-ink)] dark:hidden" aria-hidden="true" />
    </button>
  );
}
