'use client';

import { useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { sanitizeNextPath } from '@/modules/auth/redirect';

type GoogleLoginButtonProps = {
  nextPath: string;
};

/**
 * Initiates Google OAuth login via Supabase with a sanitized `?next=` callback target.
 */
export function GoogleLoginButton({ nextPath }: GoogleLoginButtonProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleGoogleLogin() {
    if (isLoading) return;
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const safeNext = sanitizeNextPath(nextPath);
      const supabase = createSupabaseBrowserClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
        },
      });

      if (error) {
        setErrorMessage('Không thể kết nối đăng nhập Google. Vui lòng thử lại.');
        setIsLoading(false);
      }
    } catch {
      setErrorMessage('Hệ thống đăng nhập chưa sẵn sàng. Vui lòng thử lại sau.');
      setIsLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={handleGoogleLogin}
        disabled={isLoading}
        className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-3 rounded-[6px] bg-[var(--brand-primary)] px-5 text-sm font-semibold text-[var(--brand-on-primary)] transition-colors hover:bg-[var(--brand-primary-hover)] disabled:cursor-not-allowed disabled:opacity-60"
      >
        <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="currentColor"
            d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
          />
        </svg>
        <span>{isLoading ? 'Đang chuyển tới Google...' : 'Đăng nhập với Google'}</span>
      </button>

      {errorMessage ? (
        <p
          role="alert"
          className="rounded-[8px] border border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] px-4 py-3 text-sm text-[var(--status-danger)]"
        >
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
