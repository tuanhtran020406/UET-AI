'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { cmsInputClass } from '@/components/cms/cms-utils';

type AdminLoginFormProps = {
  gateSegment: string;
};

/**
 * Isolated Hidden Admin Gate login form (username + password + optional TOTP 2FA).
 */
export function AdminLoginForm({ gateSegment }: AdminLoginFormProps) {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [needsTotp, setNeedsTotp] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password,
          totpCode: totpCode.trim() || undefined,
        }),
      });

      const result = (await response.json()) as {
        ok?: boolean;
        error?: string;
        code?: string;
      };

      if (!response.ok || !result.ok) {
        if (result.code === 'TOTP_REQUIRED' || result.code === 'INVALID_TOTP') {
          setNeedsTotp(true);
        }
        setError(result.error ?? 'Đăng nhập quản trị thất bại.');
        return;
      }

      router.push(`/${gateSegment}/dashboard`);
      router.refresh();
    } catch {
      setError('Lỗi kết nối máy chủ khi đăng nhập.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-sm sm:p-8">
      <div className="mb-6 space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-primary-soft)] px-3 py-1 text-xs font-semibold text-[var(--brand-primary-ink)]">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Cổng quản trị hệ thống</span>
        </span>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
          Đăng nhập Hidden Admin Gate
        </h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          Phiên quản trị độc lập dành riêng cho Ban Chủ nhiệm quản lý whitelist và phân quyền.
        </p>
      </div>

      {error ? (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-[var(--status-danger)]/30 bg-[var(--status-danger-soft)] px-4 py-3 text-sm text-[var(--status-danger)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="admin-username" className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
            Tên đăng nhập
          </label>
          <input
            id="admin-username"
            type="text"
            required
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className={cmsInputClass}
          />
        </div>

        <div>
          <label htmlFor="admin-password" className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
            Mật khẩu
          </label>
          <input
            id="admin-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={cmsInputClass}
          />
        </div>

        <div>
          <label htmlFor="admin-totp" className="mb-1 block text-sm font-semibold text-[var(--ink-primary)]">
            Mã xác thực 2FA (TOTP){needsTotp ? ' *' : ' (nếu đã bật)'}
          </label>
          <input
            id="admin-totp"
            type="text"
            inputMode="numeric"
            maxLength={8}
            required={needsTotp}
            value={totpCode}
            onChange={(e) => setTotpCode(e.target.value)}
            placeholder="6 chữ số từ ứng dụng Authenticator"
            className={cmsInputClass}
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-primary-hover)] disabled:opacity-60"
        >
          <Lock className="h-4 w-4" aria-hidden="true" />
          <span>{isSubmitting ? 'Đang xác thực...' : 'Đăng nhập quản trị'}</span>
        </button>
      </form>

      <div className="mt-6 border-t border-[var(--border-hairline)] pt-4 text-center">
        <Link
          href={`/${gateSegment}/recovery`}
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-[var(--brand-teal)] hover:text-[var(--brand-primary-ink)]"
        >
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          <span>Khôi phục mật khẩu Root Admin</span>
        </Link>
      </div>
    </div>
  );
}
